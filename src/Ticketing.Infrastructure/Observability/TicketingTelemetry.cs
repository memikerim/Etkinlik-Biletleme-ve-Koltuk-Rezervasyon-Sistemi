using System.Diagnostics;

namespace Ticketing.Infrastructure.Observability;

public static class TicketingTelemetry
{
    public const string ServiceName = "Ticketing.WebApi";
    public const string BackgroundJobsSourceName = "Ticketing.BackgroundJobs";
    public const string RedisSourceName = "Ticketing.Redis";

    public static readonly ActivitySource BackgroundJobs = new(BackgroundJobsSourceName);
    public static readonly ActivitySource Redis = new(RedisSourceName);
}
