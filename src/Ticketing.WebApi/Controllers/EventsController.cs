using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Enums;

namespace Ticketing.WebApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class EventsController : ControllerBase
{
    private readonly IAppDbContext _context;

    public EventsController(IAppDbContext context)
    {
        _context = context;
    }

    [HttpGet("sessions")]
    public async Task<ActionResult<List<EventSessionDto>>> GetPublishedSessions(CancellationToken cancellationToken)
    {
        var sessions = await _context.EventSessions
            .AsNoTracking()
            .Include(s => s.Event)
            .Include(s => s.Hall)
                .ThenInclude(h => h.Venue)
            .Where(s => s.Status == SessionStatus.Published)
            .OrderBy(s => s.StartTime)
            .Select(s => new EventSessionDto(
                s.Id,
                s.Event.Id,
                s.Event.Title,
                s.Event.Category,
                s.Event.DurationMinutes,
                s.Hall.Venue.Name,
                s.Hall.Venue.City,
                s.Hall.Name,
                s.StartTime,
                s.EndTime,
                s.BasePrice))
            .ToListAsync(cancellationToken);

        return Ok(sessions);
    }

    [HttpGet("sessions/{sessionId:guid}/seats")]
    public async Task<ActionResult<SessionSeatMapResponse>> GetSessionSeatMap(Guid sessionId, CancellationToken cancellationToken)
    {
        var session = await _context.EventSessions
            .AsNoTracking()
            .Include(s => s.Event)
            .Include(s => s.Hall)
            .FirstOrDefaultAsync(s => s.Id == sessionId, cancellationToken);

        if (session is null)
            return NotFound(new { message = "Seans bulunamadı." });

        var now = DateTime.UtcNow;

        var occupiedSeatIds = await _context.ReservationItems
            .AsNoTracking()
            .Where(ri =>
                ri.Reservation.SessionId == sessionId &&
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
            IsAvailable: !occupiedSeatIds.Contains(seat.Id))).ToList();

        return Ok(new SessionSeatMapResponse(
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
