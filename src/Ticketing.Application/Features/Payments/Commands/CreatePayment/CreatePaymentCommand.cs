using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Payments.Commands.CreatePayment;

public sealed record CreatePaymentCommand(
    Guid UserId,
    Guid ReservationId,
    string ProviderName = "Mock",
    string? IdempotencyKey = null,
    PaymentCardDetails? Card = null) : IRequest<Result<PaymentDetailDto>>;

public sealed class CreatePaymentCommandValidator : AbstractValidator<CreatePaymentCommand>
{
    public CreatePaymentCommandValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.ReservationId).NotEmpty().WithMessage("Rezervasyon kimliği zorunludur.");
        RuleFor(x => x.ProviderName).MaximumLength(50);
        RuleFor(x => x.IdempotencyKey).MaximumLength(100)
            .When(x => !string.IsNullOrWhiteSpace(x.IdempotencyKey));
    }
}

public sealed class CreatePaymentCommandHandler
    : IRequestHandler<CreatePaymentCommand, Result<PaymentDetailDto>>
{
    private readonly IAppDbContext _context;
    private readonly IPaymentProviderFactory _providerFactory;

    public CreatePaymentCommandHandler(
        IAppDbContext context,
        IPaymentProviderFactory providerFactory)
    {
        _context = context;
        _providerFactory = providerFactory;
    }

    public async Task<Result<PaymentDetailDto>> Handle(
        CreatePaymentCommand request,
        CancellationToken cancellationToken)
    {
        var normalizedKey = string.IsNullOrWhiteSpace(request.IdempotencyKey)
            ? null
            : request.IdempotencyKey.Trim();

        if (normalizedKey is not null)
        {
            var existingByKey = await _context.Payments
                .AsNoTracking()
                .Include(p => p.Tickets)
                    .ThenInclude(t => t.Seat)
                .SingleOrDefaultAsync(
                    p => p.UserId == request.UserId && p.IdempotencyKey == normalizedKey,
                    cancellationToken);

            if (existingByKey is not null)
                return Result.Success(MapToDto(existingByKey));
        }

        var reservation = await _context.Reservations
            .Include(r => r.Items)
            .Include(r => r.Payment)
                .ThenInclude(p => p!.Tickets)
                    .ThenInclude(t => t.Seat)
            .SingleOrDefaultAsync(r => r.Id == request.ReservationId && r.UserId == request.UserId, cancellationToken);

        if (reservation is null)
            return Result.Failure<PaymentDetailDto>(Error.NotFound("Reservation.NotFound", "Rezervasyon bulunamadı."));

        if (reservation.Status == ReservationStatus.Confirmed || reservation.Payment?.Status == PaymentStatus.Success)
            return Result.Failure<PaymentDetailDto>(
                Error.Conflict("Payment.AlreadyCompleted", "Bu rezervasyon için zaten başarılı bir ödeme mevcut."));

        if (reservation.Status != ReservationStatus.Pending)
            return Result.Failure<PaymentDetailDto>(
                Error.Validation("Reservation.InvalidStatus", $"Bu rezervasyon için ödeme başlatılamaz (Mevcut durum: {reservation.Status})."));

        var now = DateTime.UtcNow;
        if (reservation.ExpiresAt <= now)
        {
            reservation.Status = ReservationStatus.Expired;
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Failure<PaymentDetailDto>(
                Error.Validation("Reservation.Expired", "Rezervasyon süresi dolmuş. Ödeme başlatılamaz."));
        }

        var totalAmount = reservation.Items.Sum(i => i.Price);
        var provider = _providerFactory.GetProvider(request.ProviderName);

        var providerResult = await provider.CreatePaymentAsync(
            new PaymentProviderRequest(reservation.Id, request.UserId, totalAmount, "TRY", normalizedKey, request.Card),
            cancellationToken);

        if (!providerResult.IsSuccess)
            return Result.Failure<PaymentDetailDto>(
                Error.Validation("Payment.ProviderInitFailed", providerResult.ErrorMessage ?? "Ödeme sağlayıcısı başlatılamadı."));

        var payment = reservation.Payment;
        if (payment is null)
        {
            payment = new Payment
            {
                ReservationId = reservation.Id,
                UserId = request.UserId,
                Amount = totalAmount,
                Currency = "TRY",
                ProviderName = provider.ProviderName,
                ProviderReference = providerResult.ProviderReference,
                IdempotencyKey = normalizedKey,
                Status = PaymentStatus.Pending
            };
            _context.Payments.Add(payment);
        }
        else
        {
            payment.Amount = totalAmount;
            payment.ProviderName = provider.ProviderName;
            payment.ProviderReference = providerResult.ProviderReference;
            payment.IdempotencyKey = normalizedKey ?? payment.IdempotencyKey;
            payment.Status = PaymentStatus.Pending;
            payment.FailureReason = null;
        }

        await _context.SaveChangesAsync(cancellationToken);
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
