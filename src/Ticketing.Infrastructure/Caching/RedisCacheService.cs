using System.Text.Json;
using Microsoft.Extensions.Logging;
using StackExchange.Redis;
using Ticketing.Application.Abstractions;
using Ticketing.Infrastructure.Observability;

namespace Ticketing.Infrastructure.Caching;

public sealed class RedisCacheService : ICacheService
{
    private static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web);

    private readonly IConnectionMultiplexer _redis;
    private readonly ILogger<RedisCacheService> _logger;

    public RedisCacheService(
        IConnectionMultiplexer redis,
        ILogger<RedisCacheService> logger)
    {
        _redis = redis;
        _logger = logger;
    }

    public async Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.Redis.StartActivity("Redis.Get");
        activity?.SetTag("db.system", "redis");
        activity?.SetTag("cache.key", key);

        try
        {
            if (!_redis.IsConnected)
                return default;

            var db = _redis.GetDatabase();
            var value = await db.StringGetAsync(key);
            activity?.SetTag("cache.hit", value.HasValue);

            if (!value.HasValue)
                return default;

            return JsonSerializer.Deserialize<T>(value.ToString(), SerializerOptions);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Redis cache okuma hatası (fallback DB kullanılacak) -> Key: {CacheKey}", key);
            return default;
        }
    }

    public async Task SetAsync<T>(string key, T value, TimeSpan expiration, CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.Redis.StartActivity("Redis.Set");
        activity?.SetTag("db.system", "redis");
        activity?.SetTag("cache.key", key);

        try
        {
            if (!_redis.IsConnected)
                return;

            var db = _redis.GetDatabase();
            var json = JsonSerializer.Serialize(value, SerializerOptions);
            await db.StringSetAsync(key, json, expiration);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Redis cache yazma hatası -> Key: {CacheKey}", key);
        }
    }

    public async Task RemoveAsync(string key, CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.Redis.StartActivity("Redis.Remove");
        activity?.SetTag("db.system", "redis");
        activity?.SetTag("cache.key", key);

        try
        {
            if (!_redis.IsConnected)
                return;

            var db = _redis.GetDatabase();
            await db.KeyDeleteAsync(key);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Redis cache silme hatası -> Key: {CacheKey}", key);
        }
    }
}
