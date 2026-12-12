using Ticketing.Infrastructure.Observability;
using System.Text.Json;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;
using Ticketing.Infrastructure.Email;

namespace Ticketing.Infrastructure.BackgroundJobs;

public sealed class OutboxProcessorJob : IOutboxProcessor
{
    private const int MaxRetryCount = 5;
    private const int BatchSize = 20;

    private readonly IAppDbContext _context;
    private readonly IEmailService _emailService;
    private readonly ILogger<OutboxProcessorJob> _logger;

    public OutboxProcessorJob(
        IAppDbContext context,
        IEmailService emailService,
        ILogger<OutboxProcessorJob> logger)
    {
        _context = context;
        _emailService = emailService;
        _logger = logger;
    }

    [DisableConcurrentExecution(timeoutInSeconds: 60)]
    public async Task<int> ProcessPendingMessagesAsync(CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.BackgroundJobs.StartActivity("OutboxProcessorJob.ProcessPendingMessages");
        var messages = await _context.OutboxMessages
            .Where(m => m.ProcessedAt == null && m.RetryCount < MaxRetryCount)
            .OrderBy(m => m.CreatedAt)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        if (messages.Count == 0)
            return 0;

        var processedCount = 0;

        foreach (var message in messages)
        {
            try
            {
                if (message.Type.Equals("SimulateFailure", StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException("Simüle edilmiş outbox işleme hatası.");

                using var msgActivity = TicketingTelemetry.BackgroundJobs.StartActivity($"Outbox.{message.Type}");
                msgActivity?.SetTag("outbox.id", message.Id.ToString());
                msgActivity?.SetTag("correlation.id", message.CorrelationId ?? "none");
                using var logScope = _logger.BeginScope(new Dictionary<string, object>
                {
                    ["CorrelationId"] = message.CorrelationId ?? $"job-{Guid.NewGuid():N}"
                });
                await DispatchMessageAsync(message, cancellationToken);

                message.ProcessedAt = DateTime.UtcNow;
                message.ErrorMessage = null;
                processedCount++;
            }
            catch (Exception ex)
            {
                message.RetryCount++;
                message.ErrorMessage = ex.Message.Length > 2000 ? ex.Message[..2000] : ex.Message;

                _logger.LogWarning(
                    ex,
                    "Outbox mesajı işlenemedi -> Id: {Id}, Type: {Type}, Retry: {Retry}/{Max}",
                    message.Id, message.Type, message.RetryCount, MaxRetryCount);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
        return processedCount;
    }

    private async Task DispatchMessageAsync(OutboxMessage message, CancellationToken cancellationToken)
    {
        using var doc = JsonDocument.Parse(message.Payload);
        var root = doc.RootElement;

        switch (message.Type)
        {
            case "ReservationCreated":
            {
                var userId = GetGuid(root, "UserId");
                var title = GetString(root, "EventTitle", "Etkinlik");
                var seatCount = GetInt(root, "SeatCount", 1);
                var expiresAt = GetDateTime(root, "ExpiresAt");
                var (subject, html) = EmailTemplateBuilder.ReservationCreated(title, seatCount, expiresAt);
                await NotifyUserAsync(userId, message.Type, subject, $"{title} etkinliği için {seatCount} koltuk rezerve edildi.", html, cancellationToken);
                break;
            }
            case "ReservationExpired":
            {
                var userId = GetGuid(root, "UserId");
                var reservationId = GetGuid(root, "ReservationId") ?? Guid.Empty;
                var shortRef = reservationId != Guid.Empty ? reservationId.ToString("N")[..8] : string.Empty;

                var alreadyNotified = userId.HasValue && !string.IsNullOrEmpty(shortRef) && (
                    _context.Notifications.Local.Any(n =>
                        n.UserId == userId.Value &&
                        n.Type == "ReservationExpired" &&
                        n.Message.Contains(shortRef)) ||
                    await _context.Notifications.AnyAsync(
                        n => n.UserId == userId.Value &&
                             n.Type == "ReservationExpired" &&
                             n.Message.Contains(shortRef),
                        cancellationToken));

                if (!alreadyNotified)
                {
                    var (subject, html) = EmailTemplateBuilder.ReservationExpired(reservationId);
                    var msg = string.IsNullOrEmpty(shortRef)
                        ? "Rezervasyon süreniz dolduğu için koltuklar serbest bırakıldı."
                        : $"#{shortRef} numaralı rezervasyonunuzun süresi dolduğu için koltuklar serbest bırakıldı.";
                    await NotifyUserAsync(userId, message.Type, subject, msg, html, cancellationToken);
                }
                break;
            }
            case "PaymentSucceeded":
            {
                var userId = GetGuid(root, "UserId");
                var amount = GetDecimal(root, "Amount");
                var currency = GetString(root, "Currency", "TRY");
                var ticketCount = GetInt(root, "TicketCount", 1);
                var (subject, html) = EmailTemplateBuilder.PaymentSucceeded(amount, currency, ticketCount);
                await NotifyUserAsync(userId, message.Type, subject, $"{amount:F2} {currency} ödemeniz onaylandı, {ticketCount} biletiniz oluşturuldu.", html, cancellationToken);
                break;
            }
            case "PaymentFailed":
            {
                var userId = GetGuid(root, "UserId");
                var reason = GetString(root, "Reason", "Ödeme reddedildi.");
                var (subject, html) = EmailTemplateBuilder.PaymentFailed(reason);
                await NotifyUserAsync(userId, message.Type, subject, $"Ödeme başarısız: {reason}", html, cancellationToken);
                break;
            }
            case "PaymentRefunded":
            {
                var userId = GetGuid(root, "UserId");
                var amount = GetDecimal(root, "Amount");
                var currency = GetString(root, "Currency", "TRY");
                var (subject, html) = EmailTemplateBuilder.PaymentRefunded(amount, currency);
                await NotifyUserAsync(userId, message.Type, subject, $"{amount:F2} {currency} tutarındaki iadeniz tamamlandı.", html, cancellationToken);
                break;
            }
            case "ReportExportReady":
            {
                var userId = GetGuid(root, "RequestedByUserId");
                var reportType = GetString(root, "ReportType", "sales-summary");
                var fileName = GetString(root, "FileName", "report.csv");
                var (subject, html) = EmailTemplateBuilder.ReportExportReady(reportType, fileName);
                await NotifyUserAsync(userId, message.Type, subject, $"Talep ettiğiniz {reportType} raporu hazır ({fileName}).", html, cancellationToken);
                break;
            }
            case "EventCancelled":
            {
                var eventId = GetGuid(root, "EventId");
                var title = GetString(root, "Title", "Etkinlik");
                if (eventId.HasValue)
                {
                    var holderIds = await _context.Tickets
                        .AsNoTracking()
                        .Where(t => t.Session.EventId == eventId.Value && t.Status == TicketStatus.Active)
                        .Select(t => t.UserId)
                        .Distinct()
                        .ToListAsync(cancellationToken);

                    var (subject, html) = EmailTemplateBuilder.EventCancelled(title);
                    foreach (var holderId in holderIds)
                        await NotifyUserAsync(holderId, message.Type, subject, $"{title} etkinliği iptal edildi.", html, cancellationToken);
                }
                break;
            }
            case "UpcomingEventReminder":
            {
                var sessionId = GetGuid(root, "SessionId");
                var title = GetString(root, "EventTitle", "Etkinlik");
                var startTime = GetDateTime(root, "StartTime");
                if (sessionId.HasValue)
                {
                    var holderIds = await _context.Tickets
                        .AsNoTracking()
                        .Where(t => t.SessionId == sessionId.Value && t.Status == TicketStatus.Active)
                        .Select(t => t.UserId)
                        .Distinct()
                        .ToListAsync(cancellationToken);

                    var (subject, html) = EmailTemplateBuilder.UpcomingEventReminder(title, startTime);
                    foreach (var holderId in holderIds)
                        await NotifyUserAsync(holderId, message.Type, subject, $"{title} etkinliğiniz {startTime:dd.MM.yyyy HH:mm} UTC tarihinde başlayacak.", html, cancellationToken);
                }
                break;
            }
            default:
                _logger.LogInformation("Outbox mesajı işlendi (genel) -> Id: {Id}, Type: {Type}", message.Id, message.Type);
                break;
        }
    }

    private async Task NotifyUserAsync(
        Guid? userId,
        string type,
        string title,
        string notificationMessage,
        string emailHtml,
        CancellationToken cancellationToken)
    {
        if (!userId.HasValue)
            return;

        _context.Notifications.Add(new Notification
        {
            UserId = userId.Value,
            Type = type,
            Title = title,
            Message = notificationMessage,
            IsRead = false
        });

        var email = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.Email)
            .SingleOrDefaultAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(email))
        {
            await _emailService.SendAsync(email, title, emailHtml, cancellationToken);
        }
    }

    private static Guid? GetGuid(JsonElement root, string name) =>
        root.TryGetProperty(name, out var prop) && Guid.TryParse(prop.GetString(), out var g) ? g : null;

    private static string GetString(JsonElement root, string name, string fallback) =>
        root.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.String
            ? prop.GetString() ?? fallback
            : fallback;

    private static int GetInt(JsonElement root, string name, int fallback) =>
        root.TryGetProperty(name, out var prop) && prop.TryGetInt32(out var val) ? val : fallback;

    private static decimal GetDecimal(JsonElement root, string name) =>
        root.TryGetProperty(name, out var prop) && prop.TryGetDecimal(out var val) ? val : 0m;

    private static DateTime GetDateTime(JsonElement root, string name) =>
        root.TryGetProperty(name, out var prop) && prop.TryGetDateTime(out var dt) ? dt : DateTime.UtcNow;
}


