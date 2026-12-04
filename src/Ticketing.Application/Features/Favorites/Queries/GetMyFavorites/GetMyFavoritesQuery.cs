using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Favorites.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Favorites.Queries.GetMyFavorites;

public sealed record GetMyFavoritesQuery(Guid UserId) : IRequest<Result<List<FavoriteEventDto>>>;

public sealed class GetMyFavoritesQueryHandler
    : IRequestHandler<GetMyFavoritesQuery, Result<List<FavoriteEventDto>>>
{
    private readonly IAppDbContext _context;

    public GetMyFavoritesQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<FavoriteEventDto>>> Handle(
        GetMyFavoritesQuery request,
        CancellationToken cancellationToken)
    {
        var favorites = await _context.Favorites
            .AsNoTracking()
            .Where(f => f.UserId == request.UserId)
            .OrderByDescending(f => f.CreatedAt)
            .Select(f => new FavoriteEventDto(
                f.EventId,
                f.Event.Title,
                f.Event.Category,
                f.Event.PosterUrl,
                f.Event.Status.ToString(),
                f.CreatedAt))
            .ToListAsync(cancellationToken);

        return Result.Success(favorites);
    }
}
