using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Notifications.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Notifications.Commands.MarkAllNotificationsAsRead;

public sealed record MarkAllNotificationsAsReadCommand(Guid UserId)
    : IRequest<Result<MarkAllReadResponse>>;

public sealed class MarkAllNotificationsAsReadCommandHandler
    : IRequestHandler<MarkAllNotificationsAsReadCommand, Result<MarkAllReadResponse>>
{
    private readonly IAppDbContext _context;

    public MarkAllNotificationsAsReadCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<MarkAllReadResponse>> Handle(
        MarkAllNotificationsAsReadCommand request,
        CancellationToken cancellationToken)
    {
        var unread = await _context.Notifications
            .Where(n => n.UserId == request.UserId && !n.IsRead)
            .ToListAsync(cancellationToken);

        if (unread.Count == 0)
            return Result.Success(new MarkAllReadResponse(0));

        var now = DateTime.UtcNow;
        foreach (var n in unread)
        {
            n.IsRead = true;
            n.ReadAt = now;
        }

        await _context.SaveChangesAsync(cancellationToken);
        return Result.Success(new MarkAllReadResponse(unread.Count));
    }
}
