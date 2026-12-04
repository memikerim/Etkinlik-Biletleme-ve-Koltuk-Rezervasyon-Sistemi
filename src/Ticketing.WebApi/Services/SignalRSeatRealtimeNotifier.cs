using Microsoft.AspNetCore.SignalR;
using Ticketing.Application.Abstractions;
using Ticketing.WebApi.Hubs;

namespace Ticketing.WebApi.Services;

public sealed class SignalRSeatRealtimeNotifier : ISeatRealtimeNotifier
{
    private readonly IHubContext<SeatHub> _hubContext;
    private readonly ILogger<SignalRSeatRealtimeNotifier> _logger;

    public SignalRSeatRealtimeNotifier(
        IHubContext<SeatHub> hubContext,
        ILogger<SignalRSeatRealtimeNotifier> logger)
    {
        _hubContext = hubContext;
        _logger = logger;
    }

    public Task NotifySeatsLockedAsync(
        Guid sessionId,
        IReadOnlyCollection<Guid> seatIds,
        DateTime expiresAt,
        CancellationToken cancellationToken = default) =>
        SafeSendAsync(sessionId, "SeatLocked", new
        {
            SessionId = sessionId,
            SeatIds = seatIds,
            ExpiresAt = expiresAt,
            OccurredAt = DateTime.UtcNow
        }, cancellationToken);

    public Task NotifySeatsReleasedAsync(
        Guid sessionId,
        IReadOnlyCollection<Guid> seatIds,
        string reason,
        CancellationToken cancellationToken = default) =>
        SafeSendAsync(sessionId, "SeatReleased", new
        {
            SessionId = sessionId,
            SeatIds = seatIds,
            Reason = reason,
            OccurredAt = DateTime.UtcNow
        }, cancellationToken);

    public Task NotifySeatsSoldAsync(
        Guid sessionId,
        IReadOnlyCollection<Guid> seatIds,
        CancellationToken cancellationToken = default) =>
        SafeSendAsync(sessionId, "SeatSold", new
        {
            SessionId = sessionId,
            SeatIds = seatIds,
            OccurredAt = DateTime.UtcNow
        }, cancellationToken);

    public async Task NotifyReservationExpiredAsync(
        Guid sessionId,
        Guid reservationId,
        IReadOnlyCollection<Guid> seatIds,
        CancellationToken cancellationToken = default)
    {
        await SafeSendAsync(sessionId, "ReservationExpired", new
        {
            SessionId = sessionId,
            ReservationId = reservationId,
            SeatIds = seatIds,
            OccurredAt = DateTime.UtcNow
        }, cancellationToken);

        await NotifySeatsReleasedAsync(sessionId, seatIds, "ReservationExpired", cancellationToken);
    }

    public async Task NotifyEventCancelledAsync(
        Guid eventId,
        IReadOnlyCollection<Guid> sessionIds,
        CancellationToken cancellationToken = default)
    {
        foreach (var sessionId in sessionIds)
        {
            await SafeSendAsync(sessionId, "EventCancelled", new
            {
                EventId = eventId,
                SessionId = sessionId,
                OccurredAt = DateTime.UtcNow
            }, cancellationToken);
        }
    }

    private async Task SafeSendAsync(
        Guid sessionId,
        string eventName,
        object payload,
        CancellationToken cancellationToken)
    {
        try
        {
            var group = SeatHub.GetSessionGroupName(sessionId);
            await _hubContext.Clients.Group(group).SendAsync(eventName, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "SignalR bildirimi gönderilemedi -> Event: {EventName}, SessionId: {SessionId}", eventName, sessionId);
        }
    }
}
