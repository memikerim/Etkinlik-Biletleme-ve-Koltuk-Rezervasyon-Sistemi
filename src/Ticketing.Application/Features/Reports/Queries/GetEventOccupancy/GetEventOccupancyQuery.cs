using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reports.Queries.GetEventOccupancy;

public sealed record GetEventOccupancyQuery(Guid UserId, bool IsAdmin)
    : IRequest<Result<List<EventOccupancyDto>>>;

public sealed class GetEventOccupancyQueryHandler
    : IRequestHandler<GetEventOccupancyQuery, Result<List<EventOccupancyDto>>>
{
    private readonly IAppDbContext _context;

    public GetEventOccupancyQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<EventOccupancyDto>>> Handle(
        GetEventOccupancyQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Events.AsNoTracking();
        if (!request.IsAdmin)
            query = query.Where(e => e.OrganizerId == request.UserId);

        var data = await query
            .Select(e => new
            {
                e.Id,
                e.Title,
                Sessions = e.EventSessions
                    .Where(s => s.Status != SessionStatus.Cancelled)
                    .Select(s => new
                    {
                        Capacity = s.Hall.Seats.Count(seat => seat.IsActive),
                        Sold = s.Tickets.Count(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used)
                    })
                    .ToList()
            })
            .ToListAsync(cancellationToken);

        var result = data.Select(e =>
        {
            var totalCapacity = e.Sessions.Sum(s => s.Capacity);
            var sold = e.Sessions.Sum(s => s.Sold);
            var rate = totalCapacity == 0 ? 0 : Math.Round(sold * 100.0 / totalCapacity, 2);
            return new EventOccupancyDto(e.Id, e.Title, e.Sessions.Count, totalCapacity, sold, rate);
        }).OrderByDescending(x => x.OccupancyRate).ToList();

        return Result.Success(result);
    }
}
