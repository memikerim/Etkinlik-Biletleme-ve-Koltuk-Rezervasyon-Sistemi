using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.Tickets.Commands.ValidateTicket;
using Ticketing.Application.Features.Tickets.Dtos;
using Ticketing.Application.Features.Tickets.Queries.GetMyTickets;
using Ticketing.Application.Features.Tickets.Queries.VerifyTicketInfo;

namespace Ticketing.WebApi.Controllers;

public sealed record ValidateTicketRequest(string TicketCode);

[Route("api/v1/tickets")]
[Authorize]
public class TicketsController : BaseApiController
{
    private readonly ISender _sender;

    public TicketsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet("my")]
    public async Task<ActionResult<List<MyTicketDto>>> GetMyTickets(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new GetMyTicketsQuery(userId.Value), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("validate")]
    [Authorize(Policy = Policies.AdminOnly)]
    public async Task<ActionResult<ValidateTicketResponse>> ValidateTicketBody(
        [FromBody] ValidateTicketRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new ValidateTicketCommand(request.TicketCode), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("validate/{ticketCode}")]
    [Authorize(Policy = Policies.AdminOnly)]
    public async Task<ActionResult<ValidateTicketResponse>> ValidateTicket(
        string ticketCode,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new ValidateTicketCommand(ticketCode), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("verify/{ticketCode}")]
    [AllowAnonymous]
    public async Task<ActionResult<TicketVerificationInfoDto>> VerifyTicketInfo(
        string ticketCode,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new VerifyTicketInfoQuery(ticketCode), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}