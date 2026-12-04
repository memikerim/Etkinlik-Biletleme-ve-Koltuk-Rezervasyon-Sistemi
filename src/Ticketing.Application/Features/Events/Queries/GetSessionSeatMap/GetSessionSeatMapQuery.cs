using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Application.Features.TicketTypes;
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
            .Include(s => s.TicketTypes)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId, cancellationToken);

        if (session is null)
            return Result.Failure<SessionSeatMapResponse>(
                Error.NotFound("Session.NotFound", "Seans bulunamadı."));

        var now = DateTime.UtcNow;

        var activeItems = await _context.ReservationItems
            .AsNoTracking()
            .Where(ri =>
                ri.Reservation.SessionId == request.SessionId &&
                (ri.Reservation.Status == ReservationStatus.Confirmed ||
                 (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
            .Select(ri => new { ri.SeatId, ri.TicketTypeId })
            .ToListAsync(cancellationToken);

        var occupiedSeatIds = activeItems.Select(x => x.SeatId).ToHashSet();
        var usedCountsByTicketType = activeItems
            .Where(x => x.TicketTypeId.HasValue)
            .GroupBy(x => x.TicketTypeId!.Value)
            .ToDictionary(g => g.Key, g => g.Count());

        var seats = await _context.Seats
            .AsNoTracking()
            .Where(s => s.Hall.Id == session.Hall.Id)
            .OrderBy(s => s.RowNumber)
            .ThenBy(s => s.SeatNumber)
            .ToListAsync(cancellationToken);

        var seatItems = seats.Select(seat =>
        {
            var pricing = TicketPricingHelper.ResolveForSeat(
                session.BasePrice,
                seat.Category,
                session.TicketTypes.ToList(),
                usedCountsByTicketType,
                now);

            return new SeatMapItemDto(
                seat.Id,
                seat.RowNumber,
                seat.SeatNumber,
                seat.Category.ToString(),
                pricing.Price,
                IsAvailable: seat.IsActive && pricing.IsAvailableForSale && !occupiedSeatIds.Contains(seat.Id));
        }).ToList();

        return Result.Success(new SessionSeatMapResponse(
            session.Id,
            session.Event.Title,
            session.Hall.Name,
            session.StartTime,
            seatItems));
    }
}
