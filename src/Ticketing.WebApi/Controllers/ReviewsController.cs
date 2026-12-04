using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Features.Reviews.Commands.CreateReview;
using Ticketing.Application.Features.Reviews.Commands.DeleteReview;
using Ticketing.Application.Features.Reviews.Commands.UpdateReview;
using Ticketing.Application.Features.Reviews.Dtos;
using Ticketing.Application.Features.Reviews.Queries.GetEventReviews;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/reviews")]
public class ReviewsController : BaseApiController
{
    private readonly ISender _sender;

    public ReviewsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet("/api/v1/events/{eventId:guid}/reviews")]
    public async Task<ActionResult<EventReviewsResponse>> GetEventReviews(
        Guid eventId,
        CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetEventReviewsQuery(eventId), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize]
    [HttpPost("/api/v1/events/{eventId:guid}/reviews")]
    public async Task<ActionResult<ReviewDto>> CreateReview(
        Guid eventId,
        [FromBody] CreateReviewRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(
            new CreateReviewCommand(eventId, userId.Value, request.Rating, request.Comment),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ReviewDto>> UpdateReview(
        Guid id,
        [FromBody] UpdateReviewRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(
            new UpdateReviewCommand(id, userId.Value, request.Rating, request.Comment),
            cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize]
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteReview(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new DeleteReviewCommand(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }
}
