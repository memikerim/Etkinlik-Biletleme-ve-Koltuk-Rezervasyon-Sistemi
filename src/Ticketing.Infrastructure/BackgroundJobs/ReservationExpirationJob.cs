using Ticketing.Infrastructure.Observability;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Infrastructure.BackgroundJobs;

public sealed class ReservationExpirationJob : IReservationExpirationJob
{
    private static readonly SemaphoreSlim ConcurrencyGate = new(1, 1);

    private readonly IAppDbContext _context;
    private readonly ISeatRealtimeNotifier _realtimeNotifier;
    private readonly ILogger<ReservationExpirationJob> _logger;

    public ReservationExpirationJob(
        IAppDbContext context,
        ISeatRealtimeNotifier realtimeNotifier,
        ILogger<ReservationExpirationJob> logger)
    {
        _context = context;
        _realtimeNotifier = realtimeNotifier;
        _logger = logger;
    }

    [DisableConcurrentExecution(timeoutInSeconds: 60)]
    public async Task ExpirePendingReservationsAsync(CancellationToken cancellationToken = default)
    {
        await ConcurrencyGate.WaitAsync(cancellationToken);
        try
        {
            using var activity = TicketingTelemetry.BackgroundJobs.StartActivity("ReservationExpirationJob.ExpirePendingReservations");
            var now = DateTime.UtcNow;
            var warningThreshold = now.AddMinutes(2);

            // 1. Suresi 2 dakikadan az kalan bekleyen rezervasyonlar icin tek seferlik yaklasan sure bildirimi
            var expiringSoon = await _context.Reservations
                .Where(r => r.Status == ReservationStatus.Pending && r.ExpiresAt > now && r.ExpiresAt <= warningThreshold)
                .ToListAsync(cancellationToken);

            var addedWarnings = false;
            foreach (var reservation in expiringSoon)
            {
                var shortRef = reservation.Id.ToString("N")[..8];
                var alreadyNotified = await _context.Notifications.AnyAsync(
                    n => n.UserId == reservation.UserId &&
                         n.Type == "ReservationExpiringSoon" &&
                         n.Message.Contains(shortRef),
                    cancellationToken);

                if (!alreadyNotified)
                {
                    _context.Notifications.Add(new Notification
                    {
                        UserId = reservation.UserId,
                        Type = "ReservationExpiringSoon",
                        Title = "Rezervasyon Süreniz Bitmek Üzere",
                        Message = $"#{shortRef} numaralı rezervasyonunuzun süresi 2 dakikadan kısa süre içinde dolacak. Ödemeyi tamamlayabilir veya süreyi uzatabilirsiniz."
                    });
                    addedWarnings = true;
                }
            }

            // 2. Suresi dolan rezervasyonlari Expired yap ve SignalR + tekil Outbox tetikle
            var expired = await _context.Reservations
                .Include(r => r.Items)
                .Where(r => r.Status == ReservationStatus.Pending && r.ExpiresAt <= now)
                .ToListAsync(cancellationToken);

            if (expired.Count == 0)
            {
                if (addedWarnings)
                    await _context.SaveChangesAsync(cancellationToken);
                return;
            }

            foreach (var reservation in expired)
            {
                reservation.Status = ReservationStatus.Expired;

                var reservationIdText = reservation.Id.ToString();
                var alreadyQueued = await _context.OutboxMessages.AnyAsync(
                    o => o.Type == "ReservationExpired" && o.Payload.Contains(reservationIdText),
                    cancellationToken);

                if (!alreadyQueued)
                {
                    _context.OutboxMessages.Add(OutboxMessage.Create("ReservationExpired", new
                    {
                        ReservationId = reservation.Id,
                        UserId = reservation.UserId,
                        SessionId = reservation.SessionId,
                        ExpiredAt = now
                    }));
                }
            }

            await _context.SaveChangesAsync(cancellationToken);

            foreach (var reservation in expired)
            {
                var seatIds = reservation.Items.Select(i => i.SeatId).ToList();
                if (seatIds.Count > 0)
                {
                    await _realtimeNotifier.NotifyReservationExpiredAsync(
                        reservation.SessionId,
                        reservation.Id,
                        seatIds,
                        cancellationToken);
                }
            }

            _logger.LogInformation("{Count} adet süresi dolan rezervasyon Expired yapıldı ve SignalR/Outbox bildirimi gönderildi.", expired.Count);
        }
        finally
        {
            ConcurrencyGate.Release();
        }
    }
}