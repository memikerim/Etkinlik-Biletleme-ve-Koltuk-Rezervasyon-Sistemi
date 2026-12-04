using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Commands.CancelEvent;

public sealed record CancelEventCommand(Guid EventId, Guid UserId, bool IsAdmin) : IRequest<Result>;

public sealed class CancelEventCommandHandler : IRequestHandler<CancelEventCommand, Result>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;
    private readonly ISeatRealtimeNotifier _realtimeNotifier;

    public CancelEventCommandHandler(IAppDbContext context, ISeatRealtimeNotifier realtimeNotifier, ICacheService cache)
    {
        _context = context;
        _cache = cache;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<Result> Handle(CancelEventCommand request, CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .Include(e => e.EventSessions)
                .ThenInclude(s => s.Reservations)
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (ev is null)
            return Result.Failure(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        if (!request.IsAdmin && ev.OrganizerId != request.UserId)
            return Result.Failure(Error.Unauthorized("Event.Forbidden", "Bu etkinliği iptal etme yetkiniz yok."));

        if (ev.Status == EventStatus.Cancelled)
            return Result.Failure(Error.Conflict("Event.AlreadyCancelled", "Etkinlik zaten iptal edilmiş."));

        if (ev.Status == EventStatus.Completed)
            return Result.Failure(Error.Validation("Event.AlreadyCompleted", "Tamamlanmış bir etkinlik iptal edilemez."));

        ev.Status = EventStatus.Cancelled;

        foreach (var session in ev.EventSessions.Where(s => s.Status != SessionStatus.Completed))
        {
            session.Status = SessionStatus.Cancelled;

            foreach (var reservation in session.Reservations.Where(r => r.Status == ReservationStatus.Pending))
                reservation.Status = ReservationStatus.Cancelled;
        }

        _context.OutboxMessages.Add(Ticketing.Domain.Entities.OutboxMessage.Create("EventCancelled", new
        {
            EventId = ev.Id,
            Title = ev.Title,
            CancelledSessionCount = ev.EventSessions.Count(s => s.Status == SessionStatus.Cancelled)
        }));

        await _context.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync(CacheKeys.EventDetail(ev.Id), cancellationToken);
        await _cache.RemoveAsync(CacheKeys.PopularEvents(10), cancellationToken);

        var cancelledSessionIds = ev.EventSessions
            .Where(s => s.Status == SessionStatus.Cancelled)
            .Select(s => s.Id)
            .ToList();

        if (cancelledSessionIds.Count > 0)
            await _realtimeNotifier.NotifyEventCancelledAsync(ev.Id, cancelledSessionIds, cancellationToken);

        return Result.Success();
    }
}



