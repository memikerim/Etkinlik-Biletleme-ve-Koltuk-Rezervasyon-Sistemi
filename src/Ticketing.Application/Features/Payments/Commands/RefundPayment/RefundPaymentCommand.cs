using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Payments.Commands.RefundPayment;

public sealed record RefundPaymentCommand(
    Guid PaymentId,
    Guid UserId,
    bool IsAdmin) : IRequest<Result<PaymentDetailDto>>;

public sealed class RefundPaymentCommandHandler
    : IRequestHandler<RefundPaymentCommand, Result<PaymentDetailDto>>
{
    private readonly IAppDbContext _context;
    private readonly IPaymentProviderFactory _providerFactory;
    private readonly ISeatRealtimeNotifier _realtimeNotifier;

    public RefundPaymentCommandHandler(
        IAppDbContext context,
        IPaymentProviderFactory providerFactory, ISeatRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _providerFactory = providerFactory;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<Result<PaymentDetailDto>> Handle(
        RefundPaymentCommand request,
        CancellationToken cancellationToken)
    {
        var payment = await _context.Payments
            .Include(p => p.Reservation)
                .ThenInclude(r => r.Session)
            .Include(p => p.Tickets)
                .ThenInclude(t => t.Seat)
            .SingleOrDefaultAsync(p => p.Id == request.PaymentId, cancellationToken);

        if (payment is null)
            return Result.Failure<PaymentDetailDto>(Error.NotFound("Payment.NotFound", "Ödeme kaydı bulunamadı."));

        if (!request.IsAdmin && payment.UserId != request.UserId)
            return Result.Failure<PaymentDetailDto>(Error.Unauthorized("Payment.Forbidden", "Bu ödeme için iade yetkiniz yok."));

        if (payment.Status == PaymentStatus.Refunded)
            return Result.Success(MapToDto(payment));

        if (payment.Status != PaymentStatus.Success)
            return Result.Failure<PaymentDetailDto>(
                Error.Conflict("Payment.NotRefundable", $"Yalnızca başarılı ödemeler iade edilebilir (Mevcut: {payment.Status})."));

        if (payment.Tickets.Any(t => t.Status == TicketStatus.Used))
            return Result.Failure<PaymentDetailDto>(
                Error.Conflict("Ticket.AlreadyUsed", "Kullanılmış bilet içeren bir ödeme iade edilemez."));

        if (payment.Reservation.Session.StartTime <= DateTime.UtcNow && !request.IsAdmin)
            return Result.Failure<PaymentDetailDto>(
                Error.Validation("Session.AlreadyStarted", "Başlamış bir seansın bileti iade edilemez."));

        var provider = _providerFactory.GetProvider(payment.ProviderName);
        var refundResult = await provider.RefundPaymentAsync(payment.ProviderReference, payment.Amount, cancellationToken);

        if (!refundResult.IsSuccess)
            return Result.Failure<PaymentDetailDto>(
                Error.Validation("Payment.RefundFailed", refundResult.ErrorMessage ?? "Sağlayıcı iade işlemini gerçekleştiremedi."));

        payment.Status = PaymentStatus.Refunded;
        payment.RefundedAt = DateTime.UtcNow;
        payment.Reservation.Status = ReservationStatus.Refunded;

        foreach (var ticket in payment.Tickets)
            ticket.Status = TicketStatus.Refunded;

        _context.OutboxMessages.Add(Ticketing.Domain.Entities.OutboxMessage.Create("PaymentRefunded", new
        {
            PaymentId = payment.Id,
            ReservationId = payment.ReservationId,
            UserId = payment.UserId,
            Amount = payment.Amount,
            Currency = payment.Currency,
            RefundedAt = payment.RefundedAt
        }));

        await _context.SaveChangesAsync(cancellationToken);

        var refundedSeatIds = payment.Tickets.Select(t => t.SeatId).ToList();
        if (refundedSeatIds.Count > 0)
            await _realtimeNotifier.NotifySeatsReleasedAsync(payment.Reservation.SessionId, refundedSeatIds, "PaymentRefunded", cancellationToken);

        return Result.Success(MapToDto(payment));
    }

    private static PaymentDetailDto MapToDto(Domain.Entities.Payment payment)
    {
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

        return new PaymentDetailDto(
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
            tickets);
    }
}


