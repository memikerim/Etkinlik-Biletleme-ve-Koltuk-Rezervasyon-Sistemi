using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reports.Queries.GetPaymentStatuses;

public sealed record GetPaymentStatusesQuery(Guid UserId, bool IsAdmin)
    : IRequest<Result<List<PaymentStatusSummaryDto>>>;

public sealed class GetPaymentStatusesQueryHandler
    : IRequestHandler<GetPaymentStatusesQuery, Result<List<PaymentStatusSummaryDto>>>
{
    private readonly IAppDbContext _context;

    public GetPaymentStatusesQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<PaymentStatusSummaryDto>>> Handle(
        GetPaymentStatusesQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Payments.AsNoTracking();
        if (!request.IsAdmin)
            query = query.Where(p => p.Reservation.Session.Event.OrganizerId == request.UserId);

        var payments = await query
            .Select(p => new { Status = p.Status.ToString(), p.Amount })
            .ToListAsync(cancellationToken);

        var result = payments
            .GroupBy(p => p.Status)
            .Select(g => new PaymentStatusSummaryDto(g.Key, g.Count(), g.Sum(x => x.Amount)))
            .OrderByDescending(x => x.Count)
            .ToList();

        return Result.Success(result);
    }
}
