using Ticketing.Infrastructure.Observability;
using Ticketing.Infrastructure.Email;
using Ticketing.Infrastructure.Caching;
using Ticketing.Infrastructure.BackgroundJobs;
using Ticketing.Infrastructure.Payments;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;
using Ticketing.Application.Abstractions;
using Ticketing.Infrastructure.Caching;
using Ticketing.Infrastructure.Security;

namespace Ticketing.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<JwtSettings>(configuration.GetSection(JwtSettings.SectionName));

        services.AddSingleton<IPasswordHasher, PasswordHasher>();
        services.AddSingleton<IJwtProvider, JwtProvider>();

        var redisConnection = configuration.GetConnectionString("Redis") ?? "localhost:6379";
        services.AddSingleton<IConnectionMultiplexer>(_ =>
        {
            ConfigurationOptions options;
            if (redisConnection.StartsWith("redis://", StringComparison.OrdinalIgnoreCase) ||
                redisConnection.StartsWith("rediss://", StringComparison.OrdinalIgnoreCase))
            {
                var uri = new Uri(redisConnection);
                var userInfo = uri.UserInfo.Split(':', 2);
                options = new ConfigurationOptions
                {
                    EndPoints = { { uri.Host, uri.Port > 0 ? uri.Port : 6379 } },
                    Ssl = uri.Scheme.Equals("rediss", StringComparison.OrdinalIgnoreCase),
                    AbortOnConnectFail = false
                };
                if (userInfo.Length == 2)
                {
                    if (!string.IsNullOrEmpty(userInfo[0])) options.User = Uri.UnescapeDataString(userInfo[0]);
                    options.Password = Uri.UnescapeDataString(userInfo[1]);
                }
                else if (userInfo.Length == 1 && !string.IsNullOrEmpty(userInfo[0]))
                {
                    options.Password = Uri.UnescapeDataString(userInfo[0]);
                }
            }
            else
            {
                options = ConfigurationOptions.Parse(redisConnection);
                options.AbortOnConnectFail = false;
            }
            return ConnectionMultiplexer.Connect(options);
        });
        services.AddSingleton<IDistributedLockService, RedisDistributedLockService>();

        services.Configure<StripeSettings>(configuration.GetSection(StripeSettings.SectionName));
        services.AddScoped<IPaymentService, MockPaymentProvider>();
        services.AddScoped<IPaymentService, FailedPaymentProvider>();
        services.AddScoped<IPaymentService, StripeTestPaymentProvider>();
        services.AddScoped<IPaymentProviderFactory, PaymentProviderFactory>();

        services.AddScoped<IOutboxProcessor, OutboxProcessorJob>();
        services.AddScoped<IReservationExpirationJob, ReservationExpirationJob>();
        services.AddScoped<IUpcomingEventReminderJob, UpcomingEventReminderJob>();
        services.AddScoped<IDailySalesSummaryJob, DailySalesSummaryJob>();

        services.AddSingleton<ICacheService, RedisCacheService>();

        services.AddScoped<IReportExportJob, ReportExportJob>();
        services.AddScoped<IReportExportScheduler, ReportExportScheduler>();

        services.Configure<EmailSettings>(configuration.GetSection(EmailSettings.SectionName));
        services.AddScoped<IEmailService, SmtpEmailService>();

        services.AddSingleton<ICorrelationIdAccessor, CorrelationIdAccessor>();

        return services;
    }
}






