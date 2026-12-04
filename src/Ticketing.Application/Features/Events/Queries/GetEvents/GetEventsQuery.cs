using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Events.Queries.GetEvents;

public sealed record GetEventsQuery(string? Category = null) : IRequest<Result<List<EventSummaryDto>>>;

public sealed class GetEventsQueryHandler : IRequestHandler<GetEventsQuery, Result<List<EventSummaryDto>>>
{
    private readonly IAppDbContext _context;

    public GetEventsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<EventSummaryDto>>> Handle(GetEventsQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Events.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            var cat = request.Category.Trim().ToLower();
            query = query.Where(e => e.Category.ToLower() == cat);
        }

        var events = await query
            .OrderByDescending(e => e.CreatedAt)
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

        return Result.Success(events);
    }
}
