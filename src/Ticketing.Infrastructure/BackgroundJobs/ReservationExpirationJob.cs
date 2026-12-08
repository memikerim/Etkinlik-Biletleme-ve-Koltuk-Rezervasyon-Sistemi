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
        using var activity = TicketingTelemetry.BackgroundJobs.StartActivity("ReservationExpirationJob.ExpirePendingReservations");
        var now = DateTime.UtcNow;
        var expired = await _context.Reservations
            .Include(r => r.Items)
            .Where(r => r.Status == ReservationStatus.Pending && r.ExpiresAt <= now)
            .ToListAsync(cancellationToken);

        if (expired.Count == 0)
            return;

        foreach (var reservation in expired)
        {
            reservation.Status = ReservationStatus.Expired;
            _context.OutboxMessages.Add(OutboxMessage.Create("ReservationExpired", new
            {
                ReservationId = reservation.Id,
                UserId = reservation.UserId,
                SessionId = reservation.SessionId,
                ExpiredAt = now
            }));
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
}


