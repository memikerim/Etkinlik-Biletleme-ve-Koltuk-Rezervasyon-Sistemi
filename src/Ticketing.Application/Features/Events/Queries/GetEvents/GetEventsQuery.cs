using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Common.Models;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Queries.GetEvents;

public sealed record GetEventsQuery(
    string? Search = null,
    string? City = null,
    string? Category = null,
    Guid? VenueId = null,
    Guid? OrganizerId = null,
    DateTime? StartDateFrom = null,
    DateTime? StartDateTo = null,
    decimal? MinPrice = null,
    decimal? MaxPrice = null,
    int? MaxMinimumAge = null,
    string? Status = null,
    string? SortBy = "createdAt",
    string? SortDirection = "desc",
    int PageNumber = 1,
    int PageSize = 20) : IRequest<Result<PagedResult<EventSummaryDto>>>;

public sealed class GetEventsQueryHandler
    : IRequestHandler<GetEventsQuery, Result<PagedResult<EventSummaryDto>>>
{
    private readonly IAppDbContext _context;

    public GetEventsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<PagedResult<EventSummaryDto>>> Handle(
        GetEventsQuery request,
        CancellationToken cancellationToken)
    {
        var pageNumber = request.PageNumber < 1 ? 1 : request.PageNumber;
        var pageSize = Math.Clamp(request.PageSize, 1, 100);
        var nowUtc = DateTime.UtcNow;

        var query = _context.Events.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var termRaw = request.Search.Trim();
            var term = termRaw.ToLower();
            query = query.Where(e =>
                e.Title.Contains(termRaw) || e.Title.ToLower().Contains(term) ||
                e.Description.Contains(termRaw) || e.Description.ToLower().Contains(term) ||
                e.Category.Contains(termRaw) || e.Category.ToLower().Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            var catRaw = request.Category.Trim();
            var cat = catRaw.ToLower();
            query = query.Where(e => e.Category == catRaw || e.Category.ToLower() == cat);
        }

        if (!string.IsNullOrWhiteSpace(request.City))
        {
            var cityRaw = request.City.Trim();
            var city = cityRaw.ToLower();
            query = query.Where(e => e.EventSessions.Any(s =>
                s.Hall.Venue.City == cityRaw || s.Hall.Venue.City.ToLower() == city));
        }

        if (request.VenueId.HasValue)
            query = query.Where(e => e.EventSessions.Any(s => s.Hall.VenueId == request.VenueId.Value));

        if (request.OrganizerId.HasValue)
            query = query.Where(e => e.OrganizerId == request.OrganizerId.Value);

        DateTime? fromUtc = request.StartDateFrom.HasValue
            ? (request.StartDateFrom.Value.Kind == DateTimeKind.Utc
                ? request.StartDateFrom.Value
                : request.StartDateFrom.Value.ToUniversalTime())
            : null;

        DateTime? toUtc = request.StartDateTo.HasValue
            ? (request.StartDateTo.Value.Kind == DateTimeKind.Utc
                ? request.StartDateTo.Value
                : request.StartDateTo.Value.ToUniversalTime())
            : null;

        if (fromUtc.HasValue || toUtc.HasValue)
        {
            query = query.Where(e => e.EventSessions.Any(s =>
                (!fromUtc.HasValue || s.StartTime >= fromUtc.Value) &&
                (!toUtc.HasValue || s.StartTime <= toUtc.Value)));
        }

        if (request.MinPrice.HasValue)
        {
            var minPrice = request.MinPrice.Value;
            query = query.Where(e => e.EventSessions.Any(s =>
                (s.TicketTypes.Any(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                    ? s.TicketTypes
                        .Where(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                        .Min(t => t.Price)
                    : s.Hall.Seats.Any(seat => seat.IsActive)
                        ? s.Hall.Seats
                            .Where(seat => seat.IsActive)
                            .Min(seat =>
                                seat.Category == SeatCategory.Balcony ? s.BasePrice * 0.8m :
                                seat.Category == SeatCategory.Vip ? s.BasePrice * 1.5m : s.BasePrice)
                        : s.BasePrice) >= minPrice));
        }

        if (request.MaxPrice.HasValue)
        {
            var maxPrice = request.MaxPrice.Value;
            query = query.Where(e => e.EventSessions.Any(s =>
                (s.TicketTypes.Any(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                    ? s.TicketTypes
                        .Where(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                        .Min(t => t.Price)
                    : s.Hall.Seats.Any(seat => seat.IsActive)
                        ? s.Hall.Seats
                            .Where(seat => seat.IsActive)
                            .Min(seat =>
                                seat.Category == SeatCategory.Balcony ? s.BasePrice * 0.8m :
                                seat.Category == SeatCategory.Vip ? s.BasePrice * 1.5m : s.BasePrice)
                        : s.BasePrice) <= maxPrice));
        }

        if (request.MaxMinimumAge.HasValue)
            query = query.Where(e => e.MinimumAge <= request.MaxMinimumAge.Value);

        if (string.IsNullOrWhiteSpace(request.Status))
        {
            query = query.Where(e =>
                e.Status == EventStatus.Published &&
                (!e.EventSessions.Any() || e.EventSessions.Any(s => s.EndTime > nowUtc)));
        }
        else if (!request.Status.Trim().Equals("All", StringComparison.OrdinalIgnoreCase) &&
                 Enum.TryParse<EventStatus>(request.Status.Trim(), ignoreCase: true, out var parsedStatus))
        {
            query = parsedStatus switch
            {
                EventStatus.Completed => query.Where(e =>
                    e.Status == EventStatus.Completed ||
                    (e.Status == EventStatus.Published &&
                     e.EventSessions.Any() &&
                     e.EventSessions.All(s => s.EndTime <= nowUtc))),
                EventStatus.Published => query.Where(e =>
                    e.Status == EventStatus.Published &&
                    e.EventSessions.Any(s => s.EndTime > nowUtc)),
                _ => query.Where(e => e.Status == parsedStatus)
            };
        }

        var isAsc = string.Equals(request.SortDirection?.Trim(), "asc", StringComparison.OrdinalIgnoreCase);
        var sortBy = request.SortBy?.Trim().ToLowerInvariant() ?? "createdat";

        query = sortBy switch
        {
            "title" => isAsc ? query.OrderBy(e => e.Title) : query.OrderByDescending(e => e.Title),
            "startdate" => isAsc
                ? query.OrderBy(e => e.EventSessions.Min(s => (DateTime?)s.StartTime) ?? DateTime.MaxValue)
                : query.OrderByDescending(e => e.EventSessions.Max(s => (DateTime?)s.StartTime) ?? DateTime.MinValue),
            "price" => isAsc
                ? query.OrderBy(e => e.EventSessions.Min(s => (decimal?)(
                    s.TicketTypes.Any(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                        ? s.TicketTypes
                            .Where(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                            .Min(t => t.Price)
                        : s.Hall.Seats.Any(seat => seat.IsActive)
                            ? s.Hall.Seats
                                .Where(seat => seat.IsActive)
                                .Min(seat =>
                                    seat.Category == SeatCategory.Balcony ? s.BasePrice * 0.8m :
                                    seat.Category == SeatCategory.Vip ? s.BasePrice * 1.5m : s.BasePrice)
                            : s.BasePrice)) ?? decimal.MaxValue)
                : query.OrderByDescending(e => e.EventSessions.Max(s => (decimal?)(
                    s.TicketTypes.Any(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                        ? s.TicketTypes
                            .Where(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
                            .Min(t => t.Price)
                        : s.Hall.Seats.Any(seat => seat.IsActive)
                            ? s.Hall.Seats
                                .Where(seat => seat.IsActive)
                                .Min(seat =>
                                    seat.Category == SeatCategory.Balcony ? s.BasePrice * 0.8m :
                                    seat.Category == SeatCategory.Vip ? s.BasePrice * 1.5m : s.BasePrice)
                            : s.BasePrice)) ?? 0m),
            _ => isAsc
                ? query.OrderBy(e => e.CreatedAt)
                : query
                    .OrderBy(e =>
                        e.Status == EventStatus.Completed ||
                        (e.Status == EventStatus.Published &&
                         e.EventSessions.Any() &&
                         e.EventSessions.All(s => s.EndTime <= nowUtc))
                            ? 1
                            : 0)
                    .ThenByDescending(e => e.CreatedAt)
        };

        var totalCount = await query.CountAsync(cancellationToken);

        var rawItems = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
            .Select(e => new
            {
                e.Id,
                e.Title,
                e.Category,
                e.DurationMinutes,
                e.MinimumAge,
                e.PosterUrl,
                Status = e.Status,
                Sessions = e.EventSessions.Select(s => new
                {
                    s.StartTime,
                    s.EndTime,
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

        var items = rawItems.Select(x =>
        {
            var upcomingSession = x.Sessions
                .Where(s => s.StartTime > nowUtc)
                .OrderBy(s => s.StartTime)
                .FirstOrDefault();

            var ongoingSession = x.Sessions
                .Where(s => s.StartTime <= nowUtc && s.EndTime > nowUtc)
                .OrderBy(s => s.StartTime)
                .FirstOrDefault();

            var nextSession = upcomingSession
                ?? ongoingSession
                ?? x.Sessions.OrderByDescending(s => s.EndTime).FirstOrDefault();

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

            var isEffectivelyCompleted =
                x.Status == EventStatus.Completed ||
                (x.Status == EventStatus.Published &&
                 x.Sessions.Count > 0 &&
                 x.Sessions.All(s => s.EndTime <= nowUtc));

            var isOngoing =
                !isEffectivelyCompleted &&
                x.Status == EventStatus.Published &&
                ongoingSession is not null &&
                upcomingSession is null;

            var effectiveStatus = isEffectivelyCompleted
                ? EventStatus.Completed.ToString()
                : x.Status.ToString();

            return new EventSummaryDto(
                x.Id,
                x.Title,
                x.Category,
                x.DurationMinutes,
                x.MinimumAge,
                x.PosterUrl,
                effectiveStatus,
                x.Sessions.Count)
            {
                NextSessionDate = nextSession?.StartTime,
                NextSessionEndDate = nextSession?.EndTime,
                IsOngoing = isOngoing,
                City = nextSession?.City,
                MinPrice = minPrice
            };
        }).ToList();

        return Result.Success(PagedResult<EventSummaryDto>.Create(items, pageNumber, pageSize, totalCount));
    }
}