using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.WebApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class PaymentsController : ControllerBase
{
    private readonly IAppDbContext _context;

    public PaymentsController(IAppDbContext context)
    {
        _context = context;
    }

    [HttpPost("confirm")]
    public async Task<ActionResult<PaymentConfirmationResponse>> ConfirmPayment(
        [FromBody] ConfirmPaymentRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var reservation = await _context.Reservations
            .Include(r => r.Items)
                .ThenInclude(i => i.Seat)
            .Include(r => r.Payment)
            .FirstOrDefaultAsync(r => r.Id == request.ReservationId && r.UserId == userId.Value, cancellationToken);

        if (reservation is null)
            return NotFound(new { message = "Rezervasyon bulunamadı." });

        if (reservation.Status == ReservationStatus.Confirmed)
            return Conflict(new { message = "Bu rezervasyonun ödemesi zaten tamamlanmış." });

        if (reservation.Status != ReservationStatus.Pending)
            return BadRequest(new { message = $"Bu rezervasyon ödenemez (Mevcut durum: {reservation.Status})." });

        var now = DateTime.UtcNow;
        if (reservation.ExpiresAt <= now)
        {
            reservation.Status = ReservationStatus.Expired;
            await _context.SaveChangesAsync(cancellationToken);
            return BadRequest(new { message = "Rezervasyon süresi dolmuş. Lütfen koltukları yeniden seçin." });
        }

        var totalAmount = reservation.Items.Sum(i => i.Price);
        var providerRef = $"PAY-{Guid.NewGuid().ToString("N")[..12].ToUpperInvariant()}";

        var payment = reservation.Payment;
        if (payment is null)
        {
            payment = new Payment
            {
                ReservationId = reservation.Id,
                UserId = userId.Value,
                Amount = totalAmount,
                ProviderReference = providerRef
            };
            _context.Payments.Add(payment);
        }
        else
        {
            payment.Amount = totalAmount;
            payment.ProviderReference = providerRef;
        }

        if (request.SimulateFailure)
        {
            payment.Status = PaymentStatus.Failed;
            await _context.SaveChangesAsync(cancellationToken);

            return BadRequest(new PaymentConfirmationResponse(
                payment.Id,
                reservation.Id,
                payment.Amount,
                payment.ProviderReference,
                payment.Status.ToString(),
                new List<IssuedTicketDto>()));
        }

        payment.Status = PaymentStatus.Success;
        reservation.Status = ReservationStatus.Confirmed;

        var issuedTickets = new List<Ticket>();
        foreach (var item in reservation.Items)
        {
            var ticket = new Ticket
            {
                SessionId = reservation.SessionId,
                SeatId = item.SeatId,
                UserId = userId.Value,
                Payment = payment,
                TicketCode = $"TKT-{Guid.NewGuid().ToString("N")[..10].ToUpperInvariant()}",
                FinalPrice = item.Price,
                Status = TicketStatus.Active,
                IssuedAt = now
            };
            payment.Tickets.Add(ticket);
            issuedTickets.Add(ticket);
        }

        await _context.SaveChangesAsync(cancellationToken);

        var ticketDtos = issuedTickets.Select(t =>
        {
            var seat = reservation.Items.First(i => i.SeatId == t.SeatId).Seat;
            return new IssuedTicketDto(
                t.Id,
                t.TicketCode,
                seat.RowNumber,
                seat.SeatNumber,
                t.FinalPrice,
                t.Status.ToString(),
                t.IssuedAt);
        }).OrderBy(t => t.RowNumber).ThenBy(t => t.SeatNumber).ToList();

        return Ok(new PaymentConfirmationResponse(
            payment.Id,
            reservation.Id,
            payment.Amount,
            payment.ProviderReference,
            payment.Status.ToString(),
            ticketDtos));
    }

    private Guid? GetCurrentUserId()
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(rawId, out var id) ? id : null;
    }
}
