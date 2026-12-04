using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Favorites.Commands.RemoveFavorite;

public sealed record RemoveFavoriteCommand(Guid EventId, Guid UserId) : IRequest<Result>;

public sealed class RemoveFavoriteCommandHandler : IRequestHandler<RemoveFavoriteCommand, Result>
{
    private readonly IAppDbContext _context;

    public RemoveFavoriteCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(RemoveFavoriteCommand request, CancellationToken cancellationToken)
    {
        var favorite = await _context.Favorites
            .SingleOrDefaultAsync(f => f.EventId == request.EventId && f.UserId == request.UserId, cancellationToken);

        if (favorite is null)
            return Result.Failure(Error.NotFound("Favorite.NotFound", "Bu etkinlik favorilerinizde bulunamadı."));

        _context.Favorites.Remove(favorite);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
