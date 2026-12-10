using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Payments.Commands.FailPayment;

public sealed record FailPaymentCommand(
    Guid PaymentId,
    Guid UserId,
    bool IsAdmin,
    string? Reason = null) : IRequest<Result<PaymentDetailDto>>;

public sealed class FailPaymentCommandHandler
    : IRequestHandler<FailPaymentCommand, Result<PaymentDetailDto>>
{
    private readonly IAppDbContext _context;
    private readonly IPaymentProviderFactory _providerFactory;
    private readonly ISeatRealtimeNotifier _realtimeNotifier;

    public FailPaymentCommandHandler(
        IAppDbContext context,
        IPaymentProviderFactory providerFactory, ISeatRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _providerFactory = providerFactory;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<Result<PaymentDetailDto>> Handle(
        FailPaymentCommand request,
        CancellationToken cancellationToken)
    {
        var payment = await _context.Payments
            .Include(p => p.Reservation).ThenInclude(r => r.Items)
            .SingleOrDefaultAsync(p => p.Id == request.PaymentId, cancellationToken);

        if (payment is null)
            return Result.Failure<PaymentDetailDto>(Error.NotFound("Payment.NotFound", "Ödeme kaydı bulunamadı."));

        if (!request.IsAdmin && payment.UserId != request.UserId)
            return Result.Failure<PaymentDetailDto>(Error.Unauthorized("Payment.Forbidden", "Bu ödeme üzerinde işlem yapma yetkiniz yok."));

        if (payment.Status == PaymentStatus.Failed)
        {
            return Result.Success(new PaymentDetailDto(
                payment.Id, payment.ReservationId, payment.Amount, payment.Currency,
                payment.ProviderName, payment.ProviderReference, payment.Status.ToString(),
                payment.PaidAt, payment.RefundedAt, payment.FailureReason, new List<IssuedTicketDto>()));
        }

        if (payment.Status != PaymentStatus.Pending)
            return Result.Failure<PaymentDetailDto>(
                Error.Conflict("Payment.InvalidStatus", $"Yalnızca beklemede olan ödemeler başarısız olarak işaretlenebilir (Mevcut: {payment.Status})."));

        var provider = _providerFactory.GetProvider(payment.ProviderName);
        await provider.CancelPaymentAsync(payment.ProviderReference, cancellationToken);

        payment.Status = PaymentStatus.Failed;
        payment.FailureReason = string.IsNullOrWhiteSpace(request.Reason)
            ? "Ödeme başarısız oldu."
            : request.Reason.Trim();

        if (payment.Reservation.Status == ReservationStatus.Pending)
            payment.Reservation.Status = ReservationStatus.Cancelled;

        _context.Notifications.Add(new Ticketing.Domain.Entities.Notification
        {
            UserId = payment.UserId,
            Type = "PaymentFailed",
            Title = "Ödeme Başarısız",
            Message = $"Ödemeniz tamamlanamadı ({payment.FailureReason}). Rezervasyonunuz iptal edildi ve seçili koltuklar serbest bırakıldı."
        });

        await _context.SaveChangesAsync(cancellationToken);

        var releasedSeatIds = payment.Reservation.Items.Select(i => i.SeatId).ToList();
        if (releasedSeatIds.Count > 0)
            await _realtimeNotifier.NotifySeatsReleasedAsync(payment.Reservation.SessionId, releasedSeatIds, "PaymentFailed", cancellationToken);

        return Result.Success(new PaymentDetailDto(
            payment.Id, payment.ReservationId, payment.Amount, payment.Currency,
            payment.ProviderName, payment.ProviderReference, payment.Status.ToString(),
            payment.PaidAt, payment.RefundedAt, payment.FailureReason, new List<IssuedTicketDto>()));
    }
}

