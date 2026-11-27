namespace Ticketing.Application.Abstractions;

public interface IDistributedLockService
{
    Task<string?> AcquireLockAsync(string resourceKey, TimeSpan expiry, CancellationToken cancellationToken = default);
    Task<bool> ReleaseLockAsync(string resourceKey, string lockToken, CancellationToken cancellationToken = default);
}
