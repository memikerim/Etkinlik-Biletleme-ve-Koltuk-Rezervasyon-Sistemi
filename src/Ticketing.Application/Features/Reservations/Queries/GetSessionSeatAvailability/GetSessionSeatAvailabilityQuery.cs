using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Application.Features.TicketTypes;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reservations.Queries.GetSessionSeatAvailability;

public sealed record GetSessionSeatAvailabilityQuery(Guid SessionId, Guid? CurrentUserId = null)
    : IRequest<Result<SessionSeatAvailabilityResponse>>;

public sealed class GetSessionSeatAvailabilityQueryHandler
    : IRequestHandler<GetSessionSeatAvailabilityQuery, Result<SessionSeatAvailabilityResponse>>
{
    private readonly IAppDbContext _context;

    public GetSessionSeatAvailabilityQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<SessionSeatAvailabilityResponse>> Handle(
        GetSessionSeatAvailabilityQuery request,
        CancellationToken cancellationToken)
    {
        var session = await _context.EventSessions
            .AsNoTracking()
            .Include(s => s.Event)
            .Include(s => s.Hall)
            .Include(s => s.TicketTypes)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId, cancellationToken);

        if (session is null)
            return Result.Failure<SessionSeatAvailabilityResponse>(
                Error.NotFound("Session.NotFound", "Seans bulunamadı."));

        var now = DateTime.UtcNow;

        var activeItems = await _context.ReservationItems
            .AsNoTracking()
            .Where(ri =>
                ri.Reservation.SessionId == request.SessionId &&
                (ri.Reservation.Status == ReservationStatus.Confirmed ||
                 (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
            .Select(ri => new
            {
                ri.SeatId,
                ri.TicketTypeId,
                ri.Reservation.Status
            })
            .ToListAsync(cancellationToken);

        var soldSeatIds = activeItems
            .Where(x => x.Status == ReservationStatus.Confirmed)
            .Select(x => x.SeatId)
            .ToHashSet();

        var lockedSeatIds = activeItems
            .Where(x => x.Status == ReservationStatus.Pending)
            .Select(x => x.SeatId)
            .ToHashSet();

        var usedCountsByTicketType = activeItems
            .Where(x => x.TicketTypeId.HasValue)
            .GroupBy(x => x.TicketTypeId!.Value)
            .ToDictionary(g => g.Key, g => g.Count());

        var seats = await _context.Seats
            .AsNoTracking()
            .Where(s => s.HallId == session.HallId)
            .OrderBy(s => s.RowNumber)
            .ThenBy(s => s.SeatNumber)
            .ToListAsync(cancellationToken);

        var sessionTicketTypes = session.TicketTypes.ToList();
        var items = new List<SeatAvailabilityItemDto>(seats.Count);

        int availableCount = 0, lockedCount = 0, soldCount = 0, inactiveCount = 0;

        foreach (var seat in seats)
        {
            var pricing = TicketPricingHelper.ResolveForSeat(
                session.BasePrice,
                seat.Category,
                sessionTicketTypes,
                usedCountsByTicketType,
                now);

            string status;
            if (!seat.IsActive)
            {
                status = "Inactive";
                inactiveCount++;
            }
            else if (soldSeatIds.Contains(seat.Id))
            {
                status = "Sold";
                soldCount++;
            }
            else if (lockedSeatIds.Contains(seat.Id))
            {
                status = "Locked";
                lockedCount++;
            }
            else if (!pricing.IsAvailableForSale)
            {
                status = "Inactive";
                inactiveCount++;
            }
            else
            {
                status = "Available";
                availableCount++;
            }

            items.Add(new SeatAvailabilityItemDto(
                seat.Id,
                seat.RowNumber,
                seat.SeatNumber,
                seat.Category.ToString(),
                pricing.Price,
                status));
        }

        var currentUserActiveSeatCount = 0;
        if (request.CurrentUserId.HasValue)
        {
            var userId = request.CurrentUserId.Value;

            var pendingSeatCount = await _context.ReservationItems
                .AsNoTracking()
                .CountAsync(
                    ri => ri.Reservation.UserId == userId &&
                          ri.Reservation.SessionId == session.Id &&
                          ri.Reservation.Status == ReservationStatus.Pending &&
                          ri.Reservation.ExpiresAt > now,
                    cancellationToken);

            var activeTicketCount = await _context.Tickets
                .AsNoTracking()
                .CountAsync(
                    t => t.UserId == userId &&
                         t.SessionId == session.Id &&
                         (t.Status == TicketStatus.Active || t.Status == TicketStatus.Used),
                    cancellationToken);

            currentUserActiveSeatCount = pendingSeatCount + activeTicketCount;
        }

        return Result.Success(new SessionSeatAvailabilityResponse(
            session.Id,
            session.Event.Title,
            session.Hall.Name,
            session.StartTime,
            seats.Count,
            availableCount,
            lockedCount,
            soldCount,
            inactiveCount,
            items,
            currentUserActiveSeatCount));
    }
}
