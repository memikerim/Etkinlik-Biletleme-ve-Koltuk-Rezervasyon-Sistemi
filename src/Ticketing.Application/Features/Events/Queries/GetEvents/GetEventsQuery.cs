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

        if (request.StartDateFrom.HasValue)
        {
            var fromUtc = request.StartDateFrom.Value.Kind == DateTimeKind.Utc
                ? request.StartDateFrom.Value
                : request.StartDateFrom.Value.ToUniversalTime();
            query = query.Where(e => e.EventSessions.Any(s => s.StartTime >= fromUtc));
        }

        if (request.StartDateTo.HasValue)
        {
            var toUtc = request.StartDateTo.Value.Kind == DateTimeKind.Utc
                ? request.StartDateTo.Value
                : request.StartDateTo.Value.ToUniversalTime();
            query = query.Where(e => e.EventSessions.Any(s => s.StartTime <= toUtc));
        }

        if (request.MinPrice.HasValue)
            query = query.Where(e => e.EventSessions.Any(s => s.BasePrice >= request.MinPrice.Value));

        if (request.MaxPrice.HasValue)
            query = query.Where(e => e.EventSessions.Any(s => s.BasePrice <= request.MaxPrice.Value));

        if (request.MaxMinimumAge.HasValue)
            query = query.Where(e => e.MinimumAge <= request.MaxMinimumAge.Value);

        if (!string.IsNullOrWhiteSpace(request.Status) &&
            Enum.TryParse<EventStatus>(request.Status.Trim(), ignoreCase: true, out var parsedStatus))
        {
            query = query.Where(e => e.Status == parsedStatus);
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
                ? query.OrderBy(e => e.EventSessions.Min(s => (decimal?)s.BasePrice) ?? decimal.MaxValue)
                : query.OrderByDescending(e => e.EventSessions.Max(s => (decimal?)s.BasePrice) ?? 0m),
            _ => isAsc ? query.OrderBy(e => e.CreatedAt) : query.OrderByDescending(e => e.CreatedAt)
        };

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .Skip((pageNumber - 1) * pageSize)
            .Take(pageSize)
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

        return Result.Success(PagedResult<EventSummaryDto>.Create(items, pageNumber, pageSize, totalCount));
    }
}
