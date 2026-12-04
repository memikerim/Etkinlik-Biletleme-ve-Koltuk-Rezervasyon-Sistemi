using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;

namespace Ticketing.Application.Features.Favorites.Commands.AddFavorite;

public sealed record AddFavoriteCommand(Guid EventId, Guid UserId) : IRequest<Result>;

public sealed class AddFavoriteCommandHandler : IRequestHandler<AddFavoriteCommand, Result>
{
    private readonly IAppDbContext _context;

    public AddFavoriteCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(AddFavoriteCommand request, CancellationToken cancellationToken)
    {
        var eventExists = await _context.Events.AnyAsync(e => e.Id == request.EventId, cancellationToken);
        if (!eventExists)
            return Result.Failure(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        var exists = await _context.Favorites.AnyAsync(
            f => f.EventId == request.EventId && f.UserId == request.UserId,
            cancellationToken);

        if (exists)
            return Result.Failure(Error.Conflict("Favorite.AlreadyExists", "Bu etkinlik zaten favorilerinizde."));

        _context.Favorites.Add(new Favorite
        {
            EventId = request.EventId,
            UserId = request.UserId
        });

        await _context.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }
}
