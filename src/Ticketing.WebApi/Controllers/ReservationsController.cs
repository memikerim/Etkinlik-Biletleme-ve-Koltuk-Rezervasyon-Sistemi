using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.DependencyInjection;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Commands.CancelReservation;
using Ticketing.Application.Features.Reservations.Commands.CreateReservation;
using Ticketing.Application.Features.Reservations.Commands.ExtendReservation;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Application.Features.Reservations.Queries.GetMyReservations;
using Ticketing.Application.Features.Reservations.Queries.GetReservationById;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/reservations")]
[Authorize]
public class ReservationsController : BaseApiController
{
    private readonly ISender _sender;

    public ReservationsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpPost]
    [EnableRateLimiting("reservation-policy")]
    public async Task<ActionResult<ReservationResponse>> CreateReservation(
        [FromBody] CreateReservationRequest request,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new CreateReservationCommand(userId.Value, request.SessionId, request.SeatIds, idempotencyKey);
        var result = await _sender.Send(command, cancellationToken);

        return result.IsSuccess
            ? CreatedAtAction(nameof(GetReservationById), new { id = result.Value.ReservationId }, result.Value)
            : HandleFailure(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ReservationResponse>> GetReservationById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new GetReservationByIdQuery(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("my")]
    [HttpGet("/api/v1/users/me/reservations")]
    public async Task<ActionResult<List<ReservationResponse>>> GetMyReservations(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new GetMyReservationsQuery(userId.Value), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("{reservationId:guid}/cancel")]
    [HttpDelete("{reservationId:guid}")]
    public async Task<IActionResult> CancelReservation(Guid reservationId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new CancelReservationCommand(userId.Value, reservationId), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [HttpPost("{reservationId:guid}/extend")]
    public async Task<ActionResult<ExtendReservationResponse>> ExtendReservation(
        Guid reservationId,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new ExtendReservationCommand(userId.Value, reservationId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("{reservationId:guid}/sync-expiry")]
    public async Task<ActionResult<object>> SyncReservationExpiry(
        Guid reservationId,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var expirationJob = HttpContext.RequestServices.GetService<IReservationExpirationJob>();
        if (expirationJob is not null)
            await expirationJob.ExpirePendingReservationsAsync(cancellationToken);

        var outboxProcessor = HttpContext.RequestServices.GetService<IOutboxProcessor>();
        if (outboxProcessor is not null)
            await outboxProcessor.ProcessPendingMessagesAsync(cancellationToken);

        var result = await _sender.Send(
            new GetReservationByIdQuery(reservationId, userId.Value, IsAdmin()),
            cancellationToken);

        if (!result.IsSuccess)
            return HandleFailure(result);

        return Ok(new
        {
            reservationId = result.Value.ReservationId,
            status = result.Value.Status,
            expiresAt = result.Value.ExpiresAt
        });
    }
}