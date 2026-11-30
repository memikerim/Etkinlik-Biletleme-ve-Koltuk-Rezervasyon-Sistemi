using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Queries.GetPublishedSessions;

public sealed record GetPublishedSessionsQuery : IRequest<Result<List<EventSessionDto>>>;

public sealed class GetPublishedSessionsQueryHandler
    : IRequestHandler<GetPublishedSessionsQuery, Result<List<EventSessionDto>>>
{
    private readonly IAppDbContext _context;

    public GetPublishedSessionsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<EventSessionDto>>> Handle(
        GetPublishedSessionsQuery request,
        CancellationToken cancellationToken)
    {
        var sessions = await _context.EventSessions
            .AsNoTracking()
            .Include(s => s.Event)
            .Include(s => s.Hall)
                .ThenInclude(h => h.Venue)
            .Where(s => s.Status == SessionStatus.Published)
            .OrderBy(s => s.StartTime)
            .Select(s => new EventSessionDto(
                s.Id,
                s.Event.Id,
                s.Event.Title,
                s.Event.Category,
                s.Event.DurationMinutes,
                s.Hall.Venue.Name,
                s.Hall.Venue.City,
                s.Hall.Name,
                s.StartTime,
                s.EndTime,
                s.BasePrice))
            .ToListAsync(cancellationToken);

        return Result.Success(sessions);
    }
}
