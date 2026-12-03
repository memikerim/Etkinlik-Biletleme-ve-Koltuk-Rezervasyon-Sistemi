using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Halls.Commands.DeleteHall;

public sealed record DeleteHallCommand(Guid HallId) : IRequest<Result>;

public sealed class DeleteHallCommandHandler : IRequestHandler<DeleteHallCommand, Result>
{
    private readonly IAppDbContext _context;

    public DeleteHallCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(DeleteHallCommand request, CancellationToken cancellationToken)
    {
        var hall = await _context.Halls
            .Include(h => h.EventSessions)
            .SingleOrDefaultAsync(h => h.Id == request.HallId, cancellationToken);

        if (hall is null)
            return Result.Failure(Error.NotFound("Hall.NotFound", "Salon bulunamadı."));

        if (hall.EventSessions.Any(s => s.Status == SessionStatus.Published || s.Status == SessionStatus.Draft))
            return Result.Failure(
                Error.Conflict("Hall.HasActiveSessions", "Aktif veya taslak etkinliği bulunan bir salon silinemez."));

        if (hall.EventSessions.Any())
            return Result.Failure(
                Error.Conflict("Hall.HasHistoricalSessions", "Geçmiş etkinlik kaydı bulunan bir salon fiziksel olarak silinemez."));

        _context.Halls.Remove(hall);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
