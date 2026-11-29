using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.WebApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ReservationsController : ControllerBase
{
    private readonly IAppDbContext _context;
    private readonly IDistributedLockService _lockService;

    public ReservationsController(IAppDbContext context, IDistributedLockService lockService)
    {
        _context = context;
        _lockService = lockService;
    }

    [HttpPost]
    public async Task<ActionResult<ReservationResponse>> CreateReservation(
        [FromBody] CreateReservationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized(new { message = "Geçersiz kullanıcı kimliği." });

        var distinctSeatIds = request.SeatIds?.Distinct().OrderBy(id => id).ToList() ?? new List<Guid>();
        if (distinctSeatIds.Count == 0)
            return BadRequest(new { message = "En az bir koltuk seçmelisiniz." });

        if (distinctSeatIds.Count > 6)
            return BadRequest(new { message = "Tek seferde en fazla 6 koltuk rezerve edebilirsiniz." });

        var session = await _context.EventSessions
            .Include(s => s.Event)
            .Include(s => s.Hall)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId && s.Status == SessionStatus.Published, cancellationToken);

        if (session is null)
            return NotFound(new { message = "Yayında olan böyle bir seans bulunamadı." });

        var seats = await _context.Seats
            .Where(s => s.Hall.Id == session.Hall.Id && distinctSeatIds.Contains(s.Id))
            .ToListAsync(cancellationToken);

        if (seats.Count != distinctSeatIds.Count)
            return BadRequest(new { message = "Seçilen koltuklardan biri veya birkaçı bu salona ait değil." });

        // Deadlock önlemek için sıralı seatId'ler üzerinden Redis dağıtık kilitlerini al
        var acquiredLocks = new List<(string Key, string Token)>();
        try
        {
            foreach (var seatId in distinctSeatIds)
            {
                var lockKey = $"lock:session:{session.Id}:seat:{seatId}";
                var lockToken = await _lockService.AcquireLockAsync(lockKey, TimeSpan.FromSeconds(15), cancellationToken);

                if (lockToken is null)
                    return Conflict(new { message = "Seçtiğiniz koltuklardan biri şu an başka bir kullanıcı tarafından işlem görüyor. Lütfen tekrar deneyin." });

                acquiredLocks.Add((lockKey, lockToken));
            }

            var now = DateTime.UtcNow;

            var alreadyTakenSeatIds = await _context.ReservationItems
                .Where(ri =>
                    distinctSeatIds.Contains(ri.SeatId) &&
                    ri.Reservation.SessionId == session.Id &&
                    (ri.Reservation.Status == ReservationStatus.Confirmed ||
                     (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
                .Select(ri => ri.SeatId)
                .ToListAsync(cancellationToken);

            if (alreadyTakenSeatIds.Count > 0)
                return Conflict(new { message = "Seçtiğiniz koltuklardan biri veya birkaçı zaten rezerve edilmiş veya satılmış." });

            var reservation = new Reservation
            {
                UserId = userId.Value,
                SessionId = session.Id,
                Status = ReservationStatus.Pending,
                ExpiresAt = now.AddMinutes(10)
            };

            foreach (var seat in seats)
            {
                reservation.Items.Add(new ReservationItem
                {
                    SeatId = seat.Id,
                    Price = CalculateSeatPrice(session.BasePrice, seat.Category)
                });
            }

            _context.Reservations.Add(reservation);
            await _context.SaveChangesAsync(cancellationToken);

            var responseItems = reservation.Items.Select(item =>
            {
                var seat = seats.First(s => s.Id == item.SeatId);
                return new ReservationItemDto(
                    seat.Id,
                    seat.RowNumber,
                    seat.SeatNumber,
                    seat.Category.ToString(),
                    item.Price);
            }).OrderBy(i => i.RowNumber).ThenBy(i => i.SeatNumber).ToList();

            var response = new ReservationResponse(
                reservation.Id,
                session.Id,
                session.Event.Title,
                session.StartTime,
                reservation.Status.ToString(),
                reservation.ExpiresAt,
                responseItems.Sum(i => i.Price),
                responseItems);

            return CreatedAtAction(nameof(GetMyReservations), response);
        }
        finally
        {
            foreach (var (key, token) in acquiredLocks)
            {
                await _lockService.ReleaseLockAsync(key, token, cancellationToken);
            }
        }
    }

    [HttpGet("my")]
    public async Task<ActionResult<List<ReservationResponse>>> GetMyReservations(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var reservations = await _context.Reservations
            .AsNoTracking()
            .Include(r => r.Session)
                .ThenInclude(s => s.Event)
            .Include(r => r.Items)
                .ThenInclude(i => i.Seat)
            .Where(r => r.UserId == userId.Value)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync(cancellationToken);

        var result = reservations.Select(r => new ReservationResponse(
            r.Id,
            r.SessionId,
            r.Session.Event.Title,
            r.Session.StartTime,
            r.Status.ToString(),
            r.ExpiresAt,
            r.Items.Sum(i => i.Price),
            r.Items.Select(i => new ReservationItemDto(
                i.SeatId,
                i.Seat.RowNumber,
                i.Seat.SeatNumber,
                i.Seat.Category.ToString(),
                i.Price))
            .OrderBy(i => i.RowNumber)
            .ThenBy(i => i.SeatNumber)
            .ToList()
        )).ToList();

        return Ok(result);
    }

    [HttpDelete("{reservationId:guid}")]
    public async Task<IActionResult> CancelReservation(Guid reservationId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var reservation = await _context.Reservations
            .FirstOrDefaultAsync(r => r.Id == reservationId && r.UserId == userId.Value, cancellationToken);

        if (reservation is null)
            return NotFound(new { message = "Rezervasyon bulunamadı." });

        if (reservation.Status != ReservationStatus.Pending)
            return BadRequest(new { message = "Yalnızca beklemedeki (Pending) rezervasyonlar iptal edilebilir." });

        reservation.Status = ReservationStatus.Cancelled;
        await _context.SaveChangesAsync(cancellationToken);

        return NoContent();
    }

    private Guid? GetCurrentUserId()
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(rawId, out var id) ? id : null;
    }

    private static decimal CalculateSeatPrice(decimal basePrice, SeatCategory category) => category switch
    {
        SeatCategory.Vip => basePrice * 1.5m,
        SeatCategory.Balcony => basePrice * 0.8m,
        _ => basePrice
    };
}
