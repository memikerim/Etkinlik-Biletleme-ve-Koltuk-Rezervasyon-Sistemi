using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reservations.Commands.CancelReservation;

public sealed record CancelReservationCommand(Guid UserId, Guid ReservationId) : IRequest<Result>;

public sealed class CancelReservationCommandHandler : IRequestHandler<CancelReservationCommand, Result>
{
    private readonly IAppDbContext _context;

    public CancelReservationCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(CancelReservationCommand request, CancellationToken cancellationToken)
    {
        var reservation = await _context.Reservations
            .FirstOrDefaultAsync(r => r.Id == request.ReservationId && r.UserId == request.UserId, cancellationToken);

        if (reservation is null)
            return Result.Failure(Error.NotFound("Reservation.NotFound", "Rezervasyon bulunamadı."));

        if (reservation.Status != ReservationStatus.Pending)
            return Result.Failure(Error.Validation("Reservation.InvalidStatus", "Yalnızca beklemedeki (Pending) rezervasyonlar iptal edilebilir."));

        reservation.Status = ReservationStatus.Cancelled;
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
