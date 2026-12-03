using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Queries.GetSessionSeatMap;

public sealed record GetSessionSeatMapQuery(Guid SessionId) : IRequest<Result<SessionSeatMapResponse>>;

public sealed class GetSessionSeatMapQueryHandler
    : IRequestHandler<GetSessionSeatMapQuery, Result<SessionSeatMapResponse>>
{
    private readonly IAppDbContext _context;

    public GetSessionSeatMapQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<SessionSeatMapResponse>> Handle(
        GetSessionSeatMapQuery request,
        CancellationToken cancellationToken)
    {
        var session = await _context.EventSessions
            .AsNoTracking()
            .Include(s => s.Event)
            .Include(s => s.Hall)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId, cancellationToken);

        if (session is null)
            return Result.Failure<SessionSeatMapResponse>(
                Error.NotFound("Session.NotFound", "Seans bulunamadı."));

        var now = DateTime.UtcNow;

        var occupiedSeatIds = await _context.ReservationItems
            .AsNoTracking()
            .Where(ri =>
                ri.Reservation.SessionId == request.SessionId &&
                (ri.Reservation.Status == ReservationStatus.Confirmed ||
                 (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
            .Select(ri => ri.SeatId)
            .ToHashSetAsync(cancellationToken);

        var seats = await _context.Seats
            .AsNoTracking()
            .Where(s => s.Hall.Id == session.Hall.Id)
            .OrderBy(s => s.RowNumber)
            .ThenBy(s => s.SeatNumber)
            .ToListAsync(cancellationToken);

        var seatItems = seats.Select(seat => new SeatMapItemDto(
            seat.Id,
            seat.RowNumber,
            seat.SeatNumber,
            seat.Category.ToString(),
            CalculateSeatPrice(session.BasePrice, seat.Category),
            IsAvailable: seat.IsActive && !occupiedSeatIds.Contains(seat.Id))).ToList();

        return Result.Success(new SessionSeatMapResponse(
            session.Id,
            session.Event.Title,
            session.Hall.Name,
            session.StartTime,
            seatItems));
    }

    private static decimal CalculateSeatPrice(decimal basePrice, SeatCategory category) => category switch
    {
        SeatCategory.Vip => basePrice * 1.5m,
        SeatCategory.Balcony => basePrice * 0.8m,
        _ => basePrice
    };
}

