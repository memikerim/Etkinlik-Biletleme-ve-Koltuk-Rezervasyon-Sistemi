using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Payments.Commands.ConfirmPayment;

public sealed record ConfirmPaymentCommand(
    Guid UserId,
    Guid ReservationId,
    bool SimulateFailure = false) : IRequest<Result<PaymentConfirmationResponse>>;

public sealed class ConfirmPaymentCommandValidator : AbstractValidator<ConfirmPaymentCommand>
{
    public ConfirmPaymentCommandValidator()
    {
        RuleFor(x => x.UserId).NotEmpty().WithMessage("Kullanıcı kimliği zorunludur.");
        RuleFor(x => x.ReservationId).NotEmpty().WithMessage("Rezervasyon kimliği zorunludur.");
    }
}

public sealed class ConfirmPaymentCommandHandler
    : IRequestHandler<ConfirmPaymentCommand, Result<PaymentConfirmationResponse>>
{
    private readonly IAppDbContext _context;

    public ConfirmPaymentCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<PaymentConfirmationResponse>> Handle(
        ConfirmPaymentCommand request,
        CancellationToken cancellationToken)
    {
        var reservation = await _context.Reservations
            .Include(r => r.Items)
                .ThenInclude(i => i.Seat)
            .Include(r => r.Payment)
            .FirstOrDefaultAsync(r => r.Id == request.ReservationId && r.UserId == request.UserId, cancellationToken);

        if (reservation is null)
            return Result.Failure<PaymentConfirmationResponse>(
                Error.NotFound("Reservation.NotFound", "Rezervasyon bulunamadı."));

        if (reservation.Status == ReservationStatus.Confirmed)
            return Result.Failure<PaymentConfirmationResponse>(
                Error.Conflict("Payment.AlreadyCompleted", "Bu rezervasyonun ödemesi zaten tamamlanmış."));

        if (reservation.Status != ReservationStatus.Pending)
            return Result.Failure<PaymentConfirmationResponse>(
                Error.Validation("Reservation.InvalidStatus", $"Bu rezervasyon ödenemez (Mevcut durum: {reservation.Status})."));

        var now = DateTime.UtcNow;
        if (reservation.ExpiresAt <= now)
        {
            reservation.Status = ReservationStatus.Expired;
            await _context.SaveChangesAsync(cancellationToken);
            return Result.Failure<PaymentConfirmationResponse>(
                Error.Validation("Reservation.Expired", "Rezervasyon süresi dolmuş. Lütfen koltukları yeniden seçin."));
        }

        var totalAmount = reservation.Items.Sum(i => i.Price);
        var providerRef = $"PAY-{Guid.NewGuid().ToString("N")[..12].ToUpperInvariant()}";

        var payment = reservation.Payment;
        if (payment is null)
        {
            payment = new Payment
            {
                ReservationId = reservation.Id,
                UserId = request.UserId,
                Amount = totalAmount,
                Currency = "TRY",
                ProviderName = request.SimulateFailure ? "Failed" : "Mock",
                ProviderReference = providerRef
            };
            _context.Payments.Add(payment);
        }
        else
        {
            payment.Amount = totalAmount;
            payment.ProviderReference = providerRef;
        }

        if (request.SimulateFailure)
        {
            payment.Status = PaymentStatus.Failed;
            payment.FailureReason = "Ödeme simülasyonu başarısız olarak işaretlendi.";
            reservation.Status = ReservationStatus.Cancelled;
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Failure<PaymentConfirmationResponse>(
                Error.Validation("Payment.Failed", $"Ödeme işlemi başarısız oldu (Referans: {providerRef})."));
        }

        payment.Status = PaymentStatus.Success;
        payment.PaidAt = now;
        reservation.Status = ReservationStatus.Confirmed;

        var issuedTickets = new List<Ticket>();
        foreach (var item in reservation.Items)
        {
            var ticketCode = TicketCodeGenerator.GenerateTicketCode();
            var qrCode = TicketCodeGenerator.GenerateQrCode(reservation.SessionId, item.SeatId, ticketCode);

            var ticket = new Ticket
            {
                SessionId = reservation.SessionId,
                SeatId = item.SeatId,
                UserId = request.UserId,
                Payment = payment,
                TicketTypeId = item.TicketTypeId,
                TicketCode = ticketCode,
                QrCode = qrCode,
                FinalPrice = item.Price,
                Status = TicketStatus.Active,
                IssuedAt = now
            };
            payment.Tickets.Add(ticket);
            issuedTickets.Add(ticket);
        }

        await _context.SaveChangesAsync(cancellationToken);

        var ticketDtos = issuedTickets.Select(t =>
        {
            var seat = reservation.Items.First(i => i.SeatId == t.SeatId).Seat;
            return new IssuedTicketDto(
                t.Id,
                t.TicketCode,
                t.QrCode ?? string.Empty,
                seat.RowNumber,
                seat.SeatNumber,
                t.FinalPrice,
                t.Status.ToString(),
                t.IssuedAt);
        }).OrderBy(t => t.RowNumber).ThenBy(t => t.SeatNumber).ToList();

        return Result.Success(new PaymentConfirmationResponse(
            payment.Id,
            reservation.Id,
            payment.Amount,
            payment.ProviderReference,
            payment.Status.ToString(),
            ticketDtos));
    }
}
