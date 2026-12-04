using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reports.Queries.GetSalesSummary;

public sealed record GetSalesSummaryQuery(
    Guid UserId,
    bool IsAdmin,
    DateTime? FromDate = null,
    DateTime? ToDate = null) : IRequest<Result<SalesSummaryDto>>;

public sealed class GetSalesSummaryQueryHandler
    : IRequestHandler<GetSalesSummaryQuery, Result<SalesSummaryDto>>
{
    private readonly IAppDbContext _context;

    public GetSalesSummaryQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<SalesSummaryDto>> Handle(
        GetSalesSummaryQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Payments.AsNoTracking();

        if (!request.IsAdmin)
            query = query.Where(p => p.Reservation.Session.Event.OrganizerId == request.UserId);

        if (request.FromDate.HasValue)
        {
            var from = request.FromDate.Value.Kind == DateTimeKind.Utc
                ? request.FromDate.Value
                : request.FromDate.Value.ToUniversalTime();
            query = query.Where(p => p.CreatedAt >= from);
        }

        if (request.ToDate.HasValue)
        {
            var to = request.ToDate.Value.Kind == DateTimeKind.Utc
                ? request.ToDate.Value
                : request.ToDate.Value.ToUniversalTime();
            query = query.Where(p => p.CreatedAt <= to);
        }

        var payments = await query
            .Select(p => new
            {
                p.Status,
                p.Amount,
                p.PaidAt,
                p.CreatedAt,
                TicketCount = p.Tickets.Count(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used)
            })
            .ToListAsync(cancellationToken);

        var successful = payments.Where(p => p.Status == PaymentStatus.Success).ToList();
        var refunded = payments.Where(p => p.Status == PaymentStatus.Refunded).ToList();

        var daily = successful
            .GroupBy(p => (p.PaidAt ?? p.CreatedAt).ToString("yyyy-MM-dd"))
            .OrderBy(g => g.Key)
            .Select(g => new DailySalesPointDto(g.Key, g.Sum(x => x.TicketCount), g.Sum(x => x.Amount)))
            .ToList();

        return Result.Success(new SalesSummaryDto(
            request.FromDate,
            request.ToDate,
            successful.Count,
            successful.Sum(x => x.TicketCount),
            successful.Sum(x => x.Amount),
            refunded.Count,
            refunded.Sum(x => x.Amount),
            daily));
    }
}
