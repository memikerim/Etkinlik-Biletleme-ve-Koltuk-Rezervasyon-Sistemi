namespace Ticketing.Application.Abstractions;

public interface ICacheService
{
    Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default);
    Task SetAsync<T>(string key, T value, TimeSpan expiration, CancellationToken cancellationToken = default);
    Task RemoveAsync(string key, CancellationToken cancellationToken = default);
}

public static class CacheKeys
{
    public const string EventCategories = "ticketing:v1:events:categories";
    public const string EventCities = "ticketing:v1:events:cities";

    public static string EventDetail(Guid eventId) => $"ticketing:v1:events:{eventId}";
    public static string PopularEvents(int limit) => $"ticketing:v1:events:popular:{limit}";
    public static string HallSeats(Guid hallId) => $"ticketing:v1:halls:{hallId}:seats";
}
