using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.TicketTypes.Commands.CreateTicketType;
using Ticketing.Application.Features.TicketTypes.Commands.DeleteTicketType;
using Ticketing.Application.Features.TicketTypes.Commands.UpdateTicketType;
using Ticketing.Application.Features.TicketTypes.Dtos;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Application.Features.Reservations.Queries.GetSessionSeatAvailability;
using Ticketing.Application.Features.TicketTypes.Queries.GetTicketTypesBySession;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/sessions")]
public class SessionsController : BaseApiController
{
    private readonly ISender _sender;

    public SessionsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet("/api/v1/event-sessions/{sessionId:guid}/seat-availability")]
    public async Task<ActionResult<SessionSeatAvailabilityResponse>> GetSeatAvailability(
        Guid sessionId,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(
            new GetSessionSeatAvailabilityQuery(sessionId, GetCurrentUserId()),
            cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("{sessionId:guid}/ticket-types")]
    public async Task<ActionResult<List<TicketTypeDto>>> GetTicketTypes(
        Guid sessionId,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetTicketTypesBySessionQuery(sessionId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPost("{sessionId:guid}/ticket-types")]
    public async Task<ActionResult<TicketTypeDto>> CreateTicketType(
        Guid sessionId,
        [FromBody] CreateTicketTypeRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new CreateTicketTypeCommand(
            sessionId,
            userId.Value,
            IsAdmin(),
            request.Name,
            request.SeatCategory,
            request.Price,
            request.Quota,
            request.SaleStart,
            request.SaleEnd);

        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPut("{sessionId:guid}/ticket-types/{ticketTypeId:guid}")]
    public async Task<ActionResult<TicketTypeDto>> UpdateTicketType(
        Guid sessionId,
        Guid ticketTypeId,
        [FromBody] UpdateTicketTypeRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new UpdateTicketTypeCommand(
            sessionId,
            ticketTypeId,
            userId.Value,
            IsAdmin(),
            request.Name,
            request.SeatCategory,
            request.Price,
            request.Quota,
            request.SaleStart,
            request.SaleEnd,
            request.IsActive);

        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpDelete("{sessionId:guid}/ticket-types/{ticketTypeId:guid}")]
    public async Task<IActionResult> DeleteTicketType(
        Guid sessionId,
        Guid ticketTypeId,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new DeleteTicketTypeCommand(sessionId, ticketTypeId, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }
}

