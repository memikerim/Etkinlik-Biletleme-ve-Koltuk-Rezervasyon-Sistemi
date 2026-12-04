using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Payments.Queries.GetPaymentById;

public sealed record GetPaymentByIdQuery(
    Guid PaymentId,
    Guid UserId,
    bool IsAdmin) : IRequest<Result<PaymentDetailDto>>;

public sealed class GetPaymentByIdQueryHandler
    : IRequestHandler<GetPaymentByIdQuery, Result<PaymentDetailDto>>
{
    private readonly IAppDbContext _context;

    public GetPaymentByIdQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<PaymentDetailDto>> Handle(
        GetPaymentByIdQuery request,
        CancellationToken cancellationToken)
    {
        var payment = await _context.Payments
            .AsNoTracking()
            .Include(p => p.Tickets)
                .ThenInclude(t => t.Seat)
            .SingleOrDefaultAsync(p => p.Id == request.PaymentId, cancellationToken);

        if (payment is null)
            return Result.Failure<PaymentDetailDto>(Error.NotFound("Payment.NotFound", "Ödeme kaydı bulunamadı."));

        if (!request.IsAdmin && payment.UserId != request.UserId)
            return Result.Failure<PaymentDetailDto>(Error.Unauthorized("Payment.Forbidden", "Bu ödeme kaydını görüntüleme yetkiniz yok."));

        var tickets = payment.Tickets
            .Select(t => new IssuedTicketDto(
                t.Id,
                t.TicketCode,
                t.QrCode ?? string.Empty,
                t.Seat.RowNumber,
                t.Seat.SeatNumber,
                t.FinalPrice,
                t.Status.ToString(),
                t.IssuedAt))
            .OrderBy(t => t.RowNumber)
            .ThenBy(t => t.SeatNumber)
            .ToList();

        return Result.Success(new PaymentDetailDto(
            payment.Id,
            payment.ReservationId,
            payment.Amount,
            payment.Currency,
            payment.ProviderName,
            payment.ProviderReference,
            payment.Status.ToString(),
            payment.PaidAt,
            payment.RefundedAt,
            payment.FailureReason,
            tickets));
    }
}
