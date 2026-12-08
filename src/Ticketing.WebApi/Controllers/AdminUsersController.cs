using System.Security.Claims;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Features.Admin.Users;

namespace Ticketing.WebApi.Controllers;

[ApiController]
[Route("api/v1/admin/users")]
[Authorize(Policy = "AdminOnly")]
public sealed class AdminUsersController : ControllerBase
{
    private readonly ISender _sender;

    public AdminUsersController(ISender sender)
    {
        _sender = sender;
    }

    public sealed record UpdateUserRoleRequest(string Role);

    [HttpGet]
    public async Task<IActionResult> GetUsers([FromQuery] string? search, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetAdminUsersQuery(search), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : BadRequest(result.Error);
    }

    [HttpPatch("{userId:guid}/role")]
    public async Task<IActionResult> UpdateRole(
        Guid userId,
        [FromBody] UpdateUserRoleRequest request,
        CancellationToken cancellationToken)
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!Guid.TryParse(rawId, out var currentAdminId))
        {
            return Unauthorized();
        }

        var result = await _sender.Send(
            new UpdateUserRoleCommand(userId, currentAdminId, request.Role),
            cancellationToken);

        if (result.IsSuccess)
        {
            return Ok(result.Value);
        }

        return result.Error.Code switch
        {
            "User.NotFound" => NotFound(result.Error),
            _ => BadRequest(result.Error)
        };
    }
}
