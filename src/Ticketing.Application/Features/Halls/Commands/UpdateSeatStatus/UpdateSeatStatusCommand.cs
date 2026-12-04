using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Halls.Commands.UpdateSeatStatus;

public sealed record UpdateSeatStatusCommand(Guid HallId, Guid SeatId, bool IsActive) : IRequest<Result<HallSeatDto>>;

public sealed class UpdateSeatStatusCommandHandler : IRequestHandler<UpdateSeatStatusCommand, Result<HallSeatDto>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public UpdateSeatStatusCommandHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<HallSeatDto>> Handle(UpdateSeatStatusCommand request, CancellationToken cancellationToken)
    {
        var seat = await _context.Seats
            .SingleOrDefaultAsync(s => s.Id == request.SeatId && s.HallId == request.HallId, cancellationToken);

        if (seat is null)
            return Result.Failure<HallSeatDto>(Error.NotFound("Seat.NotFound", "Belirtilen salonda böyle bir koltuk bulunamadı."));

        if (!request.IsActive)
        {
            var now = DateTime.UtcNow;
            var hasActiveBooking = await _context.ReservationItems.AnyAsync(
                ri => ri.SeatId == seat.Id &&
                      ri.Reservation.Session.StartTime > now &&
                      (ri.Reservation.Status == ReservationStatus.Confirmed ||
                       (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)),
                cancellationToken);

            if (hasActiveBooking)
                return Result.Failure<HallSeatDto>(
                    Error.Conflict("Seat.HasActiveBooking", "Gelecek seanslarda aktif rezervasyonu veya bileti bulunan koltuk pasife alınamaz."));
        }

        seat.IsActive = request.IsActive;
        await _context.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync(CacheKeys.HallSeats(seat.HallId), cancellationToken);

        return Result.Success(new HallSeatDto(
            seat.Id,
            seat.RowNumber,
            seat.SeatNumber,
            seat.Category.ToString(),
            seat.IsActive));
    }
}

