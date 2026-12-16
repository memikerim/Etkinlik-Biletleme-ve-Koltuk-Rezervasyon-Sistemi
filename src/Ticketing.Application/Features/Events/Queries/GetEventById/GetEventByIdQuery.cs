using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Application.Features.TicketTypes;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Queries.GetEventById;

public sealed record GetEventByIdQuery(Guid EventId) : IRequest<Result<EventDetailDto>>;

public sealed class GetEventByIdQueryHandler : IRequestHandler<GetEventByIdQuery, Result<EventDetailDto>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public GetEventByIdQueryHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<EventDetailDto>> Handle(GetEventByIdQuery request, CancellationToken cancellationToken)
    {
        var cacheKey = CacheKeys.EventDetail(request.EventId);
        var cached = await _cache.GetAsync<EventDetailDto>(cacheKey, cancellationToken);
        if (cached is not null)
        {
            var cachedNow = DateTime.UtcNow;
            var cachedCompleted =
                cached.Status.Equals(EventStatus.Completed.ToString(), StringComparison.OrdinalIgnoreCase) ||
                (cached.Status.Equals(EventStatus.Published.ToString(), StringComparison.OrdinalIgnoreCase) &&
                 cached.Sessions.Count > 0 &&
                 cached.Sessions.All(s => s.EndTime <= cachedNow));

            return Result.Success(cachedCompleted
                ? cached with { Status = EventStatus.Completed.ToString() }
                : cached);
        }

        var entity = await _context.Events
            .AsNoTracking()
            .Include(e => e.EventSessions)
                .ThenInclude(s => s.Hall)
                    .ThenInclude(h => h.Venue)
            .Include(e => e.EventSessions)
                .ThenInclude(s => s.Hall)
                    .ThenInclude(h => h.Seats)
            .Include(e => e.EventSessions)
                .ThenInclude(s => s.TicketTypes)
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (entity is null)
            return Result.Failure<EventDetailDto>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        var nowUtc = DateTime.UtcNow;
        var emptyUsedCounts = new Dictionary<Guid, int>();

        var sessions = entity.EventSessions
            .OrderBy(s => s.StartTime)
            .Select(s =>
            {
                var sessionTicketTypes = s.TicketTypes.ToList();
                var activeCategories = s.Hall.Seats
                    .Where(seat => seat.IsActive)
                    .Select(seat => seat.Category)
                    .Distinct()
                    .ToList();

                var startingPrice = activeCategories
                    .Select(cat => TicketPricingHelper.ResolveForSeat(
                        s.BasePrice,
                        cat,
                        sessionTicketTypes,
                        emptyUsedCounts,
                        nowUtc))
                    .Where(p => p.IsAvailableForSale)
                    .Select(p => (decimal?)p.Price)
                    .Min() ?? s.BasePrice;

                return new EventSessionDto(
                    s.Id,
                    entity.Id,
                    entity.Title,
                    entity.Category,
                    entity.DurationMinutes,
                    s.Hall.Venue.Name,
                    s.Hall.Venue.City,
                    s.Hall.Name,
                    s.StartTime,
                    s.EndTime,
                    startingPrice);
            })
            .ToList();

        var isEffectivelyCompleted =
            entity.Status == EventStatus.Completed ||
            (entity.Status == EventStatus.Published &&
             entity.EventSessions.Count > 0 &&
             entity.EventSessions.All(s => s.EndTime <= nowUtc));

        var effectiveStatus = isEffectivelyCompleted
            ? EventStatus.Completed.ToString()
            : entity.Status.ToString();

        var ev = new EventDetailDto(
            entity.Id,
            entity.Title,
            entity.Description,
            entity.Category,
            entity.DurationMinutes,
            entity.MinimumAge,
            entity.PosterUrl,
            effectiveStatus,
            entity.OrganizerId,
            sessions);

        await _cache.SetAsync(cacheKey, ev, TimeSpan.FromMinutes(5), cancellationToken);
        return Result.Success(ev);
    }
}