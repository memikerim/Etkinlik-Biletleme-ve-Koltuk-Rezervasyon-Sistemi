using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.Halls.Commands.DeleteHall;
using Ticketing.Application.Features.Halls.Commands.GenerateSeats;
using Ticketing.Application.Features.Halls.Commands.UpdateHall;
using Ticketing.Application.Features.Halls.Commands.UpdateSeatStatus;
using Ticketing.Application.Features.Halls.Queries.GetHallSeats;
using Ticketing.Application.Features.Venues.Dtos;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/halls")]
public class HallsController : BaseApiController
{
    private readonly ISender _sender;

    public HallsController(ISender sender)
    {
        _sender = sender;
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<HallDto>> UpdateHall(
        Guid id,
        [FromBody] UpdateHallRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new UpdateHallCommand(id, request.Name, request.TotalCapacity), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteHall(Guid id, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new DeleteHallCommand(id), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [HttpGet("{hallId:guid}/seats")]
    public async Task<ActionResult<List<HallSeatDto>>> GetHallSeats(Guid hallId, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetHallSeatsQuery(hallId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpPost("{hallId:guid}/seats/generate")]
    public async Task<ActionResult<GenerateSeatsResponse>> GenerateSeats(
        Guid hallId,
        [FromBody] GenerateSeatsRequest request,
        CancellationToken cancellationToken)
    {
        var command = new GenerateSeatsCommand(hallId, request.Rows, request.SeatsPerRow, request.Category);
        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpPatch("{hallId:guid}/seats/{seatId:guid}/status")]
    public async Task<ActionResult<HallSeatDto>> UpdateSeatStatus(
        Guid hallId,
        Guid seatId,
        [FromBody] UpdateSeatStatusRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new UpdateSeatStatusCommand(hallId, seatId, request.IsActive), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}
