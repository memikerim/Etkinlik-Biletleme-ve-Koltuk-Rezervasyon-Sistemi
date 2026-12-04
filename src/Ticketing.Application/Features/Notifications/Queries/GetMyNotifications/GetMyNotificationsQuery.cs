using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Notifications.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Notifications.Queries.GetMyNotifications;

public sealed record GetMyNotificationsQuery(
    Guid UserId,
    bool OnlyUnread = false,
    int Limit = 50) : IRequest<Result<List<NotificationDto>>>;

public sealed class GetMyNotificationsQueryHandler
    : IRequestHandler<GetMyNotificationsQuery, Result<List<NotificationDto>>>
{
    private readonly IAppDbContext _context;

    public GetMyNotificationsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<NotificationDto>>> Handle(
        GetMyNotificationsQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == request.UserId);

        if (request.OnlyUnread)
            query = query.Where(n => !n.IsRead);

        var limit = Math.Clamp(request.Limit, 1, 200);

        var items = await query
            .OrderByDescending(n => n.CreatedAt)
            .Take(limit)
            .Select(n => new NotificationDto(
                n.Id,
                n.Type,
                n.Title,
                n.Message,
                n.IsRead,
                n.CreatedAt,
                n.ReadAt))
            .ToListAsync(cancellationToken);

        return Result.Success(items);
    }
}
