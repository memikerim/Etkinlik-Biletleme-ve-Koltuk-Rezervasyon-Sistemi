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
        {
            var cachedNow = DateTime.UtcNow;
            var filteredCached = cached
                .Where(e =>
                    !e.Status.Equals(EventStatus.Completed.ToString(), StringComparison.OrdinalIgnoreCase) &&
                    !e.Status.Equals(EventStatus.Cancelled.ToString(), StringComparison.OrdinalIgnoreCase) &&
                    e.NextSessionDate.HasValue &&
                    e.NextSessionDate.Value > cachedNow)
                .ToList();
            return Result.Success(filteredCached);
        }

        var nowUtc = DateTime.UtcNow;

        var rawEvents = await _context.Events
            .AsNoTracking()
            .Where(e =>
                e.Status == EventStatus.Published &&
                e.EventSessions.Any(s => s.StartTime > nowUtc))
            .OrderByDescending(e => e.EventSessions.SelectMany(s => s.Tickets).Count(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used))
            .ThenByDescending(e => e.EventSessions.Count)
            .Take(limit)
            .Select(e => new
            {
                e.Id,
                e.Title,
                e.Category,
                e.DurationMinutes,
                e.MinimumAge,
                e.PosterUrl,
                Status = e.Status.ToString(),
                Sessions = e.EventSessions.Select(s => new
                {
                    s.StartTime,
                    s.BasePrice,
                    City = s.Hall.Venue.City,
                    ActiveTicketPrices = s.TicketTypes
                        .Where(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                        .Select(t => t.Price)
                        .ToList(),
                    ActiveSeatCategories = s.Hall.Seats
                        .Where(seat => seat.IsActive)
                        .Select(seat => seat.Category)
                        .Distinct()
                        .ToList()
                }).ToList()
            })
            .ToListAsync(cancellationToken);

        var events = rawEvents.Select(x =>
        {
            var nextSession = x.Sessions
                .Where(s => s.StartTime >= nowUtc)
                .OrderBy(s => s.StartTime)
                .FirstOrDefault()
                ?? x.Sessions.OrderBy(s => s.StartTime).FirstOrDefault();

            decimal? minPrice = null;
            if (x.Sessions.Count > 0)
            {
                minPrice = x.Sessions.Min(s =>
                    s.ActiveTicketPrices.Count > 0
                        ? s.ActiveTicketPrices.Min()
                        : s.ActiveSeatCategories.Count > 0
                            ? s.ActiveSeatCategories.Min(cat =>
                                cat == SeatCategory.Balcony ? s.BasePrice * 0.8m :
                                cat == SeatCategory.Vip ? s.BasePrice * 1.5m : s.BasePrice)
                            : s.BasePrice);
            }

            return new EventSummaryDto(
                x.Id,
                x.Title,
                x.Category,
                x.DurationMinutes,
                x.MinimumAge,
                x.PosterUrl,
                x.Status,
                x.Sessions.Count)
            {
                NextSessionDate = nextSession?.StartTime,
                City = nextSession?.City,
                MinPrice = minPrice
            };
        }).ToList();

        await _cache.SetAsync(cacheKey, events, TimeSpan.FromMinutes(5), cancellationToken);
        return Result.Success(events);
    }
}