using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Tickets.Dtos;
using Ticketing.Domain.Enums;

namespace Ticketing.WebApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TicketsController : ControllerBase
{
    private readonly IAppDbContext _context;

    public TicketsController(IAppDbContext context)
    {
        _context = context;
    }

    [HttpGet("my")]
    public async Task<ActionResult<List<MyTicketDto>>> GetMyTickets(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var tickets = await _context.Tickets
            .AsNoTracking()
            .Include(t => t.Seat)
            .Include(t => t.Session)
                .ThenInclude(s => s.Event)
            .Include(t => t.Session)
                .ThenInclude(s => s.Hall)
                    .ThenInclude(h => h.Venue)
            .Where(t => t.UserId == userId.Value)
            .OrderByDescending(t => t.IssuedAt)
            .Select(t => new MyTicketDto(
                t.Id,
                t.TicketCode,
                t.Session.Event.Title,
                t.Session.Hall.Venue.Name,
                t.Session.Hall.Name,
                t.Session.StartTime,
                t.Seat.RowNumber,
                t.Seat.SeatNumber,
                t.FinalPrice,
                t.Status.ToString(),
                t.IssuedAt))
            .ToListAsync(cancellationToken);

        return Ok(tickets);
    }

    [HttpPost("validate/{ticketCode}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ValidateTicket(string ticketCode, CancellationToken cancellationToken)
    {
        var ticket = await _context.Tickets
            .Include(t => t.Seat)
            .Include(t => t.Session)
                .ThenInclude(s => s.Event)
            .FirstOrDefaultAsync(t => t.TicketCode == ticketCode, cancellationToken);

        if (ticket is null)
            return NotFound(new { message = "Bilet bulunamadı." });

        if (ticket.Status == TicketStatus.Used)
            return Conflict(new { message = "Bu bilet daha önce kullanılmış." });

        if (ticket.Status != TicketStatus.Active)
            return BadRequest(new { message = $"Bilet geçersiz durumda ({ticket.Status})." });

        ticket.Status = TicketStatus.Used;
        await _context.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "Bilet doğrulandı ve giriş onaylandı.",
            ticket.TicketCode,
            EventTitle = ticket.Session.Event.Title,
            Seat = $"{ticket.Seat.RowNumber}{ticket.Seat.SeatNumber}",
            Status = ticket.Status.ToString()
        });
    }

    private Guid? GetCurrentUserId()
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(rawId, out var id) ? id : null;
    }
}
