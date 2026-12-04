using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Commands.PublishEvent;

public sealed record PublishEventCommand(Guid EventId, Guid UserId, bool IsAdmin) : IRequest<Result>;

public sealed class PublishEventCommandHandler : IRequestHandler<PublishEventCommand, Result>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public PublishEventCommandHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result> Handle(PublishEventCommand request, CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .Include(e => e.EventSessions)
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (ev is null)
            return Result.Failure(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        if (!request.IsAdmin && ev.OrganizerId != request.UserId)
            return Result.Failure(Error.Unauthorized("Event.Forbidden", "Bu etkinliği yayına alma yetkiniz yok."));

        if (ev.Status == EventStatus.Published)
            return Result.Failure(Error.Conflict("Event.AlreadyPublished", "Etkinlik zaten yayında."));

        if (ev.Status != EventStatus.Draft)
            return Result.Failure(Error.Validation("Event.InvalidStatus", "Yalnızca taslak (Draft) durumundaki etkinlikler yayına alınabilir."));

        var now = DateTime.UtcNow;
        var draftSessions = ev.EventSessions
            .Where(s => s.Status == SessionStatus.Draft && s.StartTime > now)
            .ToList();

        if (draftSessions.Count == 0)
            return Result.Failure(
                Error.Validation("Event.NoFutureSessions", "Etkinliği yayına alabilmek için ileri tarihli en az bir oturum eklemelisiniz."));

        ev.Status = EventStatus.Published;
        foreach (var session in draftSessions)
            session.Status = SessionStatus.Published;

        await _context.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync(CacheKeys.EventDetail(ev.Id), cancellationToken);
        await _cache.RemoveAsync(CacheKeys.PopularEvents(10), cancellationToken);
        return Result.Success();
    }
}

