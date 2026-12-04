using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reports.Queries.GetRevenueByEvent;

public sealed record GetRevenueByEventQuery(Guid UserId, bool IsAdmin)
    : IRequest<Result<List<RevenueByEventDto>>>;

public sealed class GetRevenueByEventQueryHandler
    : IRequestHandler<GetRevenueByEventQuery, Result<List<RevenueByEventDto>>>
{
    private readonly IAppDbContext _context;

    public GetRevenueByEventQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<RevenueByEventDto>>> Handle(
        GetRevenueByEventQuery request,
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
                e.Category,
                Tickets = e.EventSessions
                    .SelectMany(s => s.Tickets)
                    .Where(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used)
                    .Select(t => t.FinalPrice)
                    .ToList()
            })
            .ToListAsync(cancellationToken);

        var result = data
            .Select(e => new RevenueByEventDto(e.Id, e.Title, e.Category, e.Tickets.Count, e.Tickets.Sum()))
            .OrderByDescending(x => x.TotalRevenue)
            .ToList();

        return Result.Success(result);
    }
}
