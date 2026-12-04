using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Payments.Commands.CompletePayment;

public sealed record CompletePaymentCommand(
    Guid PaymentId,
    Guid UserId,
    bool IsAdmin) : IRequest<Result<PaymentDetailDto>>;

public sealed class CompletePaymentCommandHandler
    : IRequestHandler<CompletePaymentCommand, Result<PaymentDetailDto>>
{
    private readonly IAppDbContext _context;
    private readonly IPaymentProviderFactory _providerFactory;
    private readonly ISeatRealtimeNotifier _realtimeNotifier;

    public CompletePaymentCommandHandler(
        IAppDbContext context,
        IPaymentProviderFactory providerFactory, ISeatRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _providerFactory = providerFactory;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<Result<PaymentDetailDto>> Handle(
        CompletePaymentCommand request,
        CancellationToken cancellationToken)
    {
        var payment = await _context.Payments
            .Include(p => p.Reservation)
                .ThenInclude(r => r.Items)
                    .ThenInclude(i => i.Seat)
            .Include(p => p.Tickets)
                .ThenInclude(t => t.Seat)
            .SingleOrDefaultAsync(p => p.Id == request.PaymentId, cancellationToken);

        if (payment is null)
            return Result.Failure<PaymentDetailDto>(Error.NotFound("Payment.NotFound", "Ödeme kaydı bulunamadı."));

        if (!request.IsAdmin && payment.UserId != request.UserId)
            return Result.Failure<PaymentDetailDto>(Error.Unauthorized("Payment.Forbidden", "Bu ödeme üzerinde işlem yapma yetkiniz yok."));

        // Idempotent callback: zaten tamamlandıysa mevcut sonucu döndür
        if (payment.Status == PaymentStatus.Success)
            return Result.Success(MapToDto(payment));

        if (payment.Status != PaymentStatus.Pending)
            return Result.Failure<PaymentDetailDto>(
                Error.Conflict("Payment.InvalidStatus", $"Bu ödeme tamamlanamaz (Mevcut durum: {payment.Status})."));

        var reservation = payment.Reservation;
        var now = DateTime.UtcNow;

        if (reservation.Status != ReservationStatus.Pending || reservation.ExpiresAt <= now)
        {
            if (reservation.Status == ReservationStatus.Pending && reservation.ExpiresAt <= now)
                reservation.Status = ReservationStatus.Expired;

            payment.Status = PaymentStatus.Failed;
            payment.FailureReason = "Rezervasyon süresi dolduğu veya iptal edildiği için ödeme onaylanamadı.";
            await _context.SaveChangesAsync(cancellationToken);

            var expiredSeatIds = reservation.Items.Select(i => i.SeatId).ToList();
            if (expiredSeatIds.Count > 0)
                await _realtimeNotifier.NotifyReservationExpiredAsync(reservation.SessionId, reservation.Id, expiredSeatIds, cancellationToken);

            return Result.Failure<PaymentDetailDto>(
                Error.Conflict("Reservation.Expired", payment.FailureReason));
        }

        var provider = _providerFactory.GetProvider(payment.ProviderName);
        var verifyResult = await provider.VerifyPaymentAsync(payment.ProviderReference, cancellationToken);

        if (!verifyResult.IsSuccess)
        {
            payment.Status = PaymentStatus.Failed;
            payment.FailureReason = verifyResult.ErrorMessage ?? "Ödeme sağlayıcı doğrulaması başarısız.";
            reservation.Status = ReservationStatus.Cancelled;
            await _context.SaveChangesAsync(cancellationToken);

            var failedSeatIds = reservation.Items.Select(i => i.SeatId).ToList();
            if (failedSeatIds.Count > 0)
                await _realtimeNotifier.NotifySeatsReleasedAsync(reservation.SessionId, failedSeatIds, "PaymentFailed", cancellationToken);

            return Result.Failure<PaymentDetailDto>(
                Error.Validation("Payment.VerificationFailed", payment.FailureReason));
        }

        payment.Status = PaymentStatus.Success;
        payment.PaidAt = now;
        payment.FailureReason = null;
        reservation.Status = ReservationStatus.Confirmed;

        foreach (var item in reservation.Items)
        {
            var ticketCode = TicketCodeGenerator.GenerateTicketCode();
            var qrCode = TicketCodeGenerator.GenerateQrCode(reservation.SessionId, item.SeatId, ticketCode);

            _context.Tickets.Add(new Ticket
            {
                SessionId = reservation.SessionId,
                SeatId = item.SeatId,
                UserId = payment.UserId,
                PaymentId = payment.Id,
                TicketTypeId = item.TicketTypeId,
                TicketCode = ticketCode,
                QrCode = qrCode,
                FinalPrice = item.Price,
                Status = TicketStatus.Active,
                IssuedAt = now,
                Seat = item.Seat
            });
        }

        _context.OutboxMessages.Add(Ticketing.Domain.Entities.OutboxMessage.Create("PaymentSucceeded", new
        {
            PaymentId = payment.Id,
            ReservationId = reservation.Id,
            UserId = payment.UserId,
            Amount = payment.Amount,
            Currency = payment.Currency,
            TicketCount = reservation.Items.Count
        }));

        await _context.SaveChangesAsync(cancellationToken);

        var soldSeatIds = reservation.Items.Select(i => i.SeatId).ToList();
        if (soldSeatIds.Count > 0)
            await _realtimeNotifier.NotifySeatsSoldAsync(reservation.SessionId, soldSeatIds, cancellationToken);

        return Result.Success(MapToDto(payment));
    }

    private static PaymentDetailDto MapToDto(Payment payment)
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



