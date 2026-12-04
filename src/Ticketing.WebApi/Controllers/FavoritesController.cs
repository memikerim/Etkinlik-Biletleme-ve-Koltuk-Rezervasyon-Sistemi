using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Features.Favorites.Commands.AddFavorite;
using Ticketing.Application.Features.Favorites.Commands.RemoveFavorite;
using Ticketing.Application.Features.Favorites.Dtos;
using Ticketing.Application.Features.Favorites.Queries.GetMyFavorites;

namespace Ticketing.WebApi.Controllers;

[Authorize]
public class FavoritesController : BaseApiController
{
    private readonly ISender _sender;

    public FavoritesController(ISender sender)
    {
        _sender = sender;
    }

    [HttpPost("/api/v1/events/{eventId:guid}/favorite")]
    public async Task<IActionResult> AddFavorite(Guid eventId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new AddFavoriteCommand(eventId, userId.Value), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [HttpDelete("/api/v1/events/{eventId:guid}/favorite")]
    public async Task<IActionResult> RemoveFavorite(Guid eventId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new RemoveFavoriteCommand(eventId, userId.Value), cancellationToken);
        return result.IsSuccess ? NoContent() : HandleFailure(result);
    }

    [HttpGet("/api/v1/users/me/favorites")]
    public async Task<ActionResult<List<FavoriteEventDto>>> GetMyFavorites(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new GetMyFavoritesQuery(userId.Value), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}
