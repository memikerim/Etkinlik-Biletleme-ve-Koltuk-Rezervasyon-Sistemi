using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reports.Queries.GetTicketTypeSales;

public sealed record GetTicketTypeSalesQuery(Guid UserId, bool IsAdmin)
    : IRequest<Result<List<TicketTypeSalesDto>>>;

public sealed class GetTicketTypeSalesQueryHandler
    : IRequestHandler<GetTicketTypeSalesQuery, Result<List<TicketTypeSalesDto>>>
{
    private readonly IAppDbContext _context;

    public GetTicketTypeSalesQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<TicketTypeSalesDto>>> Handle(
        GetTicketTypeSalesQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Tickets
            .AsNoTracking()
            .Where(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used);

        if (!request.IsAdmin)
            query = query.Where(t => t.Session.Event.OrganizerId == request.UserId);

        var tickets = await query
            .Select(t => new
            {
                Name = t.TicketType != null ? t.TicketType.Name : t.Seat.Category.ToString(),
                t.FinalPrice
            })
            .ToListAsync(cancellationToken);

        var result = tickets
            .GroupBy(t => t.Name)
            .Select(g => new TicketTypeSalesDto(g.Key, g.Count(), g.Sum(x => x.FinalPrice)))
            .OrderByDescending(x => x.TicketsSold)
            .ToList();

        return Result.Success(result);
    }
}
