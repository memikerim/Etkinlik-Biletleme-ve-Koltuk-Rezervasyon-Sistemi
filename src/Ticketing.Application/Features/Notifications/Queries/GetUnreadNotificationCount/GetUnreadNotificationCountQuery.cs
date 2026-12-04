using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Notifications.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Notifications.Queries.GetUnreadNotificationCount;

public sealed record GetUnreadNotificationCountQuery(Guid UserId)
    : IRequest<Result<UnreadNotificationCountDto>>;

public sealed class GetUnreadNotificationCountQueryHandler
    : IRequestHandler<GetUnreadNotificationCountQuery, Result<UnreadNotificationCountDto>>
{
    private readonly IAppDbContext _context;

    public GetUnreadNotificationCountQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<UnreadNotificationCountDto>> Handle(
        GetUnreadNotificationCountQuery request,
        CancellationToken cancellationToken)
    {
        var count = await _context.Notifications
            .CountAsync(n => n.UserId == request.UserId && !n.IsRead, cancellationToken);

        return Result.Success(new UnreadNotificationCountDto(count));
    }
}
