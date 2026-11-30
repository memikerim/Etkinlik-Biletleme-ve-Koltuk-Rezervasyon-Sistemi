using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Features.Reservations.Commands.CancelReservation;
using Ticketing.Application.Features.Reservations.Commands.CreateReservation;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Application.Features.Reservations.Queries.GetMyReservations;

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
    public async Task<ActionResult<ReservationResponse>> CreateReservation(
        [FromBody] CreateReservationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new CreateReservationCommand(userId.Value, request.SessionId, request.SeatIds);
        var result = await _sender.Send(command, cancellationToken);

        return result.IsSuccess
            ? CreatedAtAction(nameof(GetMyReservations), result.Value)
            : HandleFailure(result);
    }

    [HttpGet("my")]
    public async Task<ActionResult<List<ReservationResponse>>> GetMyReservations(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new GetMyReservationsQuery(userId.Value), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpDelete("{reservationId:guid}")]
    public async Task<IActionResult> CancelReservation(Guid reservationId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new CancelReservationCommand(userId.Value, reservationId), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }
}

