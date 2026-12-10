using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Ticketing.Application.Common.Models;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.Events.Commands.CancelEvent;
using Ticketing.Application.Features.Events.Commands.CreateEvent;
using Ticketing.Application.Features.Events.Commands.CreateEventSession;
using Ticketing.Application.Features.Events.Commands.DeleteEvent;
using Ticketing.Application.Features.Events.Commands.PublishEvent;
using Ticketing.Application.Features.Events.Commands.UpdateEvent;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Application.Features.Events.Queries.GetEventById;
using Ticketing.Application.Features.Events.Queries.GetEventCategories;
using Ticketing.Application.Features.Events.Queries.GetEventCities;
using Ticketing.Application.Features.Events.Queries.GetEventOrganizers;
using Ticketing.Application.Features.Events.Queries.GetEvents;
using Ticketing.Application.Features.Events.Queries.GetPopularEvents;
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

    [HttpGet]
        [EnableRateLimiting("search-policy")]
    public async Task<ActionResult<PagedResult<EventSummaryDto>>> GetEvents(
        [FromQuery] string? search,
        [FromQuery] string? city,
        [FromQuery] string? category,
        [FromQuery] Guid? venueId,
        [FromQuery] Guid? organizerId,
        [FromQuery] DateTime? startDateFrom,
        [FromQuery] DateTime? startDateTo,
        [FromQuery] decimal? minPrice,
        [FromQuery] decimal? maxPrice,
        [FromQuery] int? maxMinimumAge,
        [FromQuery] string? status,
        [FromQuery] string? sortBy = "createdAt",
        [FromQuery] string? sortDirection = "desc",
        [FromQuery] int pageNumber = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var query = new GetEventsQuery(
            search, city, category, venueId, organizerId,
            startDateFrom, startDateTo, minPrice, maxPrice,
            maxMinimumAge, status, sortBy, sortDirection,
            pageNumber, pageSize);

        var result = await _sender.Send(query, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("categories")]
    public async Task<ActionResult<List<string>>> GetCategories(CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetEventCategoriesQuery(), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("cities")]
    public async Task<ActionResult<List<string>>> GetCities(CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetEventCitiesQuery(), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("organizers")]
    public async Task<ActionResult<List<EventOrganizerOptionDto>>> GetOrganizers(CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetEventOrganizersQuery(), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("popular")]
    public async Task<ActionResult<List<EventSummaryDto>>> GetPopularEvents(
        [FromQuery] int limit = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await _sender.Send(new GetPopularEventsQuery(limit), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<EventDetailDto>> GetEventById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetEventByIdQuery(id), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPost]
    public async Task<ActionResult<EventSummaryDto>> CreateEvent(
        [FromBody] CreateEventRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new CreateEventCommand(
            userId.Value,
            request.Title,
            request.Description,
            request.Category,
            request.DurationMinutes,
            request.MinimumAge,
            request.PosterUrl);

        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess
            ? CreatedAtAction(nameof(GetEventById), new { id = result.Value.Id }, result.Value)
            : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<EventSummaryDto>> UpdateEvent(
        Guid id,
        [FromBody] UpdateEventRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new UpdateEventCommand(
            id,
            userId.Value,
            IsAdmin(),
            request.Title,
            request.Description,
            request.Category,
            request.DurationMinutes,
            request.MinimumAge,
            request.PosterUrl);

        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteEvent(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new DeleteEventCommand(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPost("{id:guid}/sessions")]
    public async Task<ActionResult<EventSessionDto>> CreateEventSession(
        Guid id,
        [FromBody] CreateEventSessionRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new CreateEventSessionCommand(
            id,
            userId.Value,
            IsAdmin(),
            request.HallId,
            request.StartTime,
            request.EndTime,
            request.BasePrice);

        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPost("{id:guid}/publish")]
    public async Task<IActionResult> PublishEvent(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new PublishEventCommand(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [Authorize(Policy = Policies.OrganizerOnly)]
    [HttpPost("{id:guid}/cancel")]
    public async Task<IActionResult> CancelEvent(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new CancelEventCommand(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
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

