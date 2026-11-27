using StackExchange.Redis;
using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Caching;

public sealed class RedisDistributedLockService : IDistributedLockService
{
    private readonly IConnectionMultiplexer _redis;

    private const string ReleaseScript = """
        if redis.call('get', KEYS[1]) == ARGV[1] then
            return redis.call('del', KEYS[1])
        else
            return 0
        end
        """;

    public RedisDistributedLockService(IConnectionMultiplexer redis)
    {
        _redis = redis;
    }

    public async Task<string?> AcquireLockAsync(string resourceKey, TimeSpan expiry, CancellationToken cancellationToken = default)
    {
        var db = _redis.GetDatabase();
        var lockToken = Guid.NewGuid().ToString("N");

        bool acquired = await db.StringSetAsync(
            key: resourceKey,
            value: lockToken,
            expiry: expiry,
            when: When.NotExists);

        return acquired ? lockToken : null;
    }

    public async Task<bool> ReleaseLockAsync(string resourceKey, string lockToken, CancellationToken cancellationToken = default)
    {
        var db = _redis.GetDatabase();
        var result = (int)await db.ScriptEvaluateAsync(
            ReleaseScript,
            keys: new RedisKey[] { resourceKey },
            values: new RedisValue[] { lockToken });

        return result == 1;
    }
}
