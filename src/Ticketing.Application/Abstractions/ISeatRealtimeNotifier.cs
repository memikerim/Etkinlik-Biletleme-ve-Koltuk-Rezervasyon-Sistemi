namespace Ticketing.Application.Abstractions;

public interface ISeatRealtimeNotifier
{
    Task NotifySeatsLockedAsync(Guid sessionId, IReadOnlyCollection<Guid> seatIds, DateTime expiresAt, CancellationToken cancellationToken = default);
    Task NotifySeatsReleasedAsync(Guid sessionId, IReadOnlyCollection<Guid> seatIds, string reason, CancellationToken cancellationToken = default);
    Task NotifySeatsSoldAsync(Guid sessionId, IReadOnlyCollection<Guid> seatIds, CancellationToken cancellationToken = default);
    Task NotifyReservationExpiredAsync(Guid sessionId, Guid reservationId, IReadOnlyCollection<Guid> seatIds, CancellationToken cancellationToken = default);
    Task NotifyEventCancelledAsync(Guid eventId, IReadOnlyCollection<Guid> sessionIds, CancellationToken cancellationToken = default);
}
