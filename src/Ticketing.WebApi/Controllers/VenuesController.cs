using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.Halls.Commands.CreateHall;
using Ticketing.Application.Features.Halls.Queries.GetHallsByVenue;
using Ticketing.Application.Features.Venues.Commands.CreateVenue;
using Ticketing.Application.Features.Venues.Commands.DeleteVenue;
using Ticketing.Application.Features.Venues.Commands.UpdateVenue;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Application.Features.Venues.Queries.GetVenueById;
using Ticketing.Application.Features.Venues.Queries.GetVenues;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/venues")]
public class VenuesController : BaseApiController
{
    private readonly ISender _sender;

    public VenuesController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet]
    public async Task<ActionResult<List<VenueDto>>> GetVenues(
        [FromQuery] string? city,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetVenuesQuery(city), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<VenueDetailDto>> GetVenueById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetVenueByIdQuery(id), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpPost]
    public async Task<ActionResult<VenueDto>> CreateVenue(
        [FromBody] CreateVenueRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new CreateVenueCommand(request.Name, request.City, request.Address), cancellationToken);
        return result.IsSuccess
            ? CreatedAtAction(nameof(GetVenueById), new { id = result.Value.Id }, result.Value)
            : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<VenueDto>> UpdateVenue(
        Guid id,
        [FromBody] UpdateVenueRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new UpdateVenueCommand(id, request.Name, request.City, request.Address), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteVenue(Guid id, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new DeleteVenueCommand(id), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [HttpGet("{venueId:guid}/halls")]
    public async Task<ActionResult<List<HallDto>>> GetHallsByVenue(Guid venueId, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetHallsByVenueQuery(venueId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpPost("{venueId:guid}/halls")]
    public async Task<ActionResult<HallDto>> CreateHall(
        Guid venueId,
        [FromBody] CreateHallRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new CreateHallCommand(venueId, request.Name, request.TotalCapacity), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}
