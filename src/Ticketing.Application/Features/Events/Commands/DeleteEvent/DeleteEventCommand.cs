using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Commands.DeleteEvent;

public sealed record DeleteEventCommand(Guid EventId, Guid UserId, bool IsAdmin) : IRequest<Result>;

public sealed class DeleteEventCommandHandler : IRequestHandler<DeleteEventCommand, Result>
{
    private readonly IAppDbContext _context;

    public DeleteEventCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(DeleteEventCommand request, CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .Include(e => e.EventSessions)
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (ev is null)
            return Result.Failure(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        if (!request.IsAdmin && ev.OrganizerId != request.UserId)
            return Result.Failure(Error.Unauthorized("Event.Forbidden", "Yalnızca kendi oluşturduğunuz etkinliği silebilirsiniz."));

        if (ev.Status != EventStatus.Draft || ev.EventSessions.Any())
            return Result.Failure(
                Error.Conflict("Event.CannotDelete", "Yalnızca taslak (Draft) durumundaki ve oturumu bulunmayan etkinlikler silinebilir. Yayındaki etkinlikler için iptal (cancel) kullanın."));

        _context.Events.Remove(ev);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
