using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.TicketTypes.Commands.DeleteTicketType;

public sealed record DeleteTicketTypeCommand(
    Guid SessionId,
    Guid TicketTypeId,
    Guid UserId,
    bool IsAdmin) : IRequest<Result>;

public sealed class DeleteTicketTypeCommandHandler : IRequestHandler<DeleteTicketTypeCommand, Result>
{
    private readonly IAppDbContext _context;

    public DeleteTicketTypeCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(DeleteTicketTypeCommand request, CancellationToken cancellationToken)
    {
        var ticketType = await _context.TicketTypes
            .Include(t => t.Session)
                .ThenInclude(s => s.Event)
            .SingleOrDefaultAsync(t => t.Id == request.TicketTypeId && t.SessionId == request.SessionId, cancellationToken);

        if (ticketType is null)
            return Result.Failure(Error.NotFound("TicketType.NotFound", "Bilet türü bulunamadı."));

        if (!request.IsAdmin && ticketType.Session.Event.OrganizerId != request.UserId)
            return Result.Failure(Error.Unauthorized("TicketType.Forbidden", "Bu bilet türünü silme yetkiniz yok."));

        var isInUse = await _context.ReservationItems
            .AnyAsync(ri => ri.TicketTypeId == ticketType.Id, cancellationToken);

        if (isInUse)
            return Result.Failure(
                Error.Conflict("TicketType.InUse", "Rezervasyon veya bilet kaydında kullanılmış bir bilet türü silinemez; pasife alabilirsiniz."));

        _context.TicketTypes.Remove(ticketType);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
