using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.Outbox.Commands.ProcessOutboxNow;
using Ticketing.Application.Features.Outbox.Dtos;
using Ticketing.Application.Features.Outbox.Queries.GetOutboxMessages;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/admin/outbox")]
[Authorize(Policy = Policies.AdminOnly)]
public class OutboxController : BaseApiController
{
    private readonly ISender _sender;

    public OutboxController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet]
    public async Task<ActionResult<List<OutboxMessageDto>>> GetOutboxMessages(
        [FromQuery] bool onlyUnprocessed = false,
        [FromQuery] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var result = await _sender.Send(new GetOutboxMessagesQuery(onlyUnprocessed, limit), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("process-now")]
    public async Task<ActionResult<ProcessOutboxResponse>> ProcessNow(CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new ProcessOutboxNowCommand(), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}
