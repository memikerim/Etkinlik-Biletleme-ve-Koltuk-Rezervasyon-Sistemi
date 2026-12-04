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
    private readonly ISeatRealtimeNotifier _realtimeNotifier;

    public CancelReservationCommandHandler(
        IAppDbContext context,
        ISeatRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<Result> Handle(CancelReservationCommand request, CancellationToken cancellationToken)
    {
        var reservation = await _context.Reservations
            .Include(r => r.Items)
            .SingleOrDefaultAsync(r => r.Id == request.ReservationId && r.UserId == request.UserId, cancellationToken);

        if (reservation is null)
            return Result.Failure(Error.NotFound("Reservation.NotFound", "Rezervasyon bulunamadı."));

        if (reservation.Status != ReservationStatus.Pending)
            return Result.Failure(
                Error.Conflict("Reservation.CannotCancel", $"Yalnızca beklemede olan rezervasyonlar iptal edilebilir (Mevcut durum: {reservation.Status})."));

        reservation.Status = ReservationStatus.Cancelled;
        await _context.SaveChangesAsync(cancellationToken);

        var seatIds = reservation.Items.Select(i => i.SeatId).ToList();
        if (seatIds.Count > 0)
        {
            await _realtimeNotifier.NotifySeatsReleasedAsync(
                reservation.SessionId,
                seatIds,
                "ReservationCancelled",
                cancellationToken);
        }

        return Result.Success();
    }
}
