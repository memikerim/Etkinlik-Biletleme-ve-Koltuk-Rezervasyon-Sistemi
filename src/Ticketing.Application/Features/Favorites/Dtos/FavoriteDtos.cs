namespace Ticketing.Application.Features.Favorites.Dtos;

public record FavoriteEventDto(
    Guid EventId,
    string Title,
    string Category,
    string? PosterUrl,
    string Status,
    DateTime FavoritedAt);
