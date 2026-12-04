using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reservations.Queries.GetReservationById;

public sealed record GetReservationByIdQuery(
    Guid ReservationId,
    Guid UserId,
    bool IsAdmin) : IRequest<Result<ReservationResponse>>;

public sealed class GetReservationByIdQueryHandler
    : IRequestHandler<GetReservationByIdQuery, Result<ReservationResponse>>
{
    private readonly IAppDbContext _context;

    public GetReservationByIdQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<ReservationResponse>> Handle(
        GetReservationByIdQuery request,
        CancellationToken cancellationToken)
    {
        var reservation = await _context.Reservations
            .AsNoTracking()
            .Include(r => r.Session)
                .ThenInclude(s => s.Event)
            .Include(r => r.Items)
                .ThenInclude(i => i.Seat)
            .SingleOrDefaultAsync(r => r.Id == request.ReservationId, cancellationToken);

        if (reservation is null)
            return Result.Failure<ReservationResponse>(
                Error.NotFound("Reservation.NotFound", "Rezervasyon bulunamadı."));

        if (!request.IsAdmin && reservation.UserId != request.UserId)
            return Result.Failure<ReservationResponse>(
                Error.Unauthorized("Reservation.Forbidden", "Bu rezervasyonu görüntüleme yetkiniz yok."));

        var items = reservation.Items
            .Select(i => new ReservationItemDto(
                i.SeatId,
                i.Seat.RowNumber,
                i.Seat.SeatNumber,
                i.Seat.Category.ToString(),
                i.Price))
            .OrderBy(i => i.RowNumber)
            .ThenBy(i => i.SeatNumber)
            .ToList();

        return Result.Success(new ReservationResponse(
            reservation.Id,
            reservation.SessionId,
            reservation.Session.Event.Title,
            reservation.Session.StartTime,
            reservation.Status.ToString(),
            reservation.ExpiresAt,
            items.Sum(i => i.Price),
            items));
    }
}
