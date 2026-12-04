using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reservations.Commands.ExtendReservation;

public sealed record ExtendReservationCommand(
    Guid UserId,
    Guid ReservationId) : IRequest<Result<ExtendReservationResponse>>;

public sealed class ExtendReservationCommandHandler
    : IRequestHandler<ExtendReservationCommand, Result<ExtendReservationResponse>>
{
    private const int MaxExtensions = 1;
    private const int ExtensionMinutes = 5;
    private readonly IAppDbContext _context;

    public ExtendReservationCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<ExtendReservationResponse>> Handle(
        ExtendReservationCommand request,
        CancellationToken cancellationToken)
    {
        var reservation = await _context.Reservations
            .Include(r => r.Session)
            .SingleOrDefaultAsync(r => r.Id == request.ReservationId, cancellationToken);

        if (reservation is null)
            return Result.Failure<ExtendReservationResponse>(
                Error.NotFound("Reservation.NotFound", "Rezervasyon bulunamadı."));

        if (reservation.UserId != request.UserId)
            return Result.Failure<ExtendReservationResponse>(
                Error.Unauthorized("Reservation.Forbidden", "Yalnızca kendi rezervasyonunuzun süresini uzatabilirsiniz."));

        if (reservation.Status != ReservationStatus.Pending)
            return Result.Failure<ExtendReservationResponse>(
                Error.Conflict("Reservation.NotPending", "Yalnızca beklemede (Pending) olan rezervasyonların süresi uzatılabilir."));

        var now = DateTime.UtcNow;
        if (reservation.ExpiresAt <= now)
        {
            reservation.Status = ReservationStatus.Expired;
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Failure<ExtendReservationResponse>(
                Error.Conflict("Reservation.Expired", "Rezervasyon süresi dolmuş. Lütfen yeni rezervasyon oluşturun."));
        }

        if (reservation.ExtensionCount >= MaxExtensions)
            return Result.Failure<ExtendReservationResponse>(
                Error.Conflict("Reservation.MaxExtensionReached", "Rezervasyon süresi en fazla 1 kez uzatılabilir."));

        if (reservation.Session.StartTime <= now)
            return Result.Failure<ExtendReservationResponse>(
                Error.Validation("Session.AlreadyStarted", "Başlamış bir seansın rezervasyon süresi uzatılmaz."));

        var extendedAt = reservation.ExpiresAt.AddMinutes(ExtensionMinutes);
        reservation.ExpiresAt = extendedAt > reservation.Session.StartTime
            ? reservation.Session.StartTime
            : extendedAt;
        reservation.ExtensionCount++;

        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new ExtendReservationResponse(
            reservation.Id,
            reservation.ExpiresAt,
            reservation.ExtensionCount,
            MaxExtensions - reservation.ExtensionCount));
    }
}
