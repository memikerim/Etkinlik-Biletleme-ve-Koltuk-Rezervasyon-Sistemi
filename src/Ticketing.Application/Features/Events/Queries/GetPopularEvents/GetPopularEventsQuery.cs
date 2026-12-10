using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Queries.GetPopularEvents;

public sealed record GetPopularEventsQuery(int Limit = 10) : IRequest<Result<List<EventSummaryDto>>>;

public sealed class GetPopularEventsQueryHandler
    : IRequestHandler<GetPopularEventsQuery, Result<List<EventSummaryDto>>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public GetPopularEventsQueryHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<List<EventSummaryDto>>> Handle(
        GetPopularEventsQuery request,
        CancellationToken cancellationToken)
    {
        var limit = Math.Clamp(request.Limit, 1, 50);
        var cacheKey = CacheKeys.PopularEvents(limit);

        var cached = await _cache.GetAsync<List<EventSummaryDto>>(cacheKey, cancellationToken);
        if (cached is not null)
            return Result.Success(cached);

        var events = await _context.Events
            .AsNoTracking()
            .Where(e => e.Status == EventStatus.Published)
            .OrderByDescending(e => e.EventSessions.SelectMany(s => s.Tickets).Count(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used))
            .ThenByDescending(e => e.EventSessions.Count)
            .Take(limit)
            .Select(e => new EventSummaryDto(
                e.Id,
                e.Title,
                e.Category,
                e.DurationMinutes,
                e.MinimumAge,
                e.PosterUrl,
                e.Status.ToString(),
                e.EventSessions.Count))
            .ToListAsync(cancellationToken);

        await _cache.SetAsync(cacheKey, events, TimeSpan.FromMinutes(5), cancellationToken);
        return Result.Success(events);
    }
}
