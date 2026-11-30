using MediatR;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Application.Features.Events.Queries.GetPublishedSessions;
using Ticketing.Application.Features.Events.Queries.GetSessionSeatMap;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/events")]
public class EventsController : BaseApiController
{
    private readonly ISender _sender;

    public EventsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet("sessions")]
    public async Task<ActionResult<List<EventSessionDto>>> GetPublishedSessions(CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetPublishedSessionsQuery(), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("sessions/{sessionId:guid}/seats")]
    public async Task<ActionResult<SessionSeatMapResponse>> GetSessionSeatMap(Guid sessionId, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetSessionSeatMapQuery(sessionId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}

