using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Npgsql;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Serilog;
using Ticketing.Application.Abstractions;
using Ticketing.Infrastructure.Observability;
using Ticketing.Application.Common.Security;
using Ticketing.Domain.Enums;
using Ticketing.Infrastructure;
using Ticketing.Infrastructure.Security;
using Ticketing.Persistence;
using Ticketing.Persistence.Seed;
using Ticketing.WebApi.HealthChecks;
using Ticketing.WebApi.Hubs;
using Ticketing.WebApi.Middlewares;
using Ticketing.WebApi.Services;
using Ticketing.WebApi.Swagger;

Log.Logger = new LoggerConfiguration()
    .MinimumLevel.Information()
    .Enrich.FromLogContext()
    .WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] [{CorrelationId}] {Message:lj}{NewLine}{Exception}")
    .WriteTo.File(
        path: Path.Combine(AppContext.BaseDirectory, "logs", "ticketing-.log"),
        rollingInterval: RollingInterval.Day,
        retainedFileCountLimit: 14,
        outputTemplate: "{Timestamp:yyyy-MM-dd HH:mm:ss.fff zzz} [{Level:u3}] [{CorrelationId}] {Message:lj}{NewLine}{Exception}")
    .CreateLogger();

try
{
    var builder = WebApplication.CreateBuilder(args);

    builder.Host.UseSerilog();

    // 1. Kestrel Request Size Limit (10 MB global)
    builder.WebHost.ConfigureKestrel(options =>
    {
        options.Limits.MaxRequestBodySize = 10 * 1024 * 1024;
    });

    builder.Services.AddControllers();
    builder.Services.AddSignalR();
    builder.Services.AddScoped<ISeatRealtimeNotifier, SignalRSeatRealtimeNotifier>();

    var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("DefaultConnection bağlantı dizesi bulunamadı.");

    if (connectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
        connectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        var uri = new Uri(connectionString);
        var userInfo = uri.UserInfo.Split(':', 2);
        var csb = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = uri.AbsolutePath.TrimStart('/'),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
            SslMode = SslMode.Require,
            TrustServerCertificate = true
        };
        connectionString = csb.ConnectionString;
    }
    // NormalizePostgresConnectionString

    builder.Services.AddPersistence(connectionString);
    builder.Services.AddInfrastructure(builder.Configuration);

    // 2. OpenTelemetry (HTTP + HttpClient + PostgreSQL + Redis + Background Jobs)
    builder.Services.AddOpenTelemetry()
        .ConfigureResource(resource => resource.AddService(TicketingTelemetry.ServiceName))
        .WithTracing(tracing => tracing
            .AddSource(TicketingTelemetry.BackgroundJobsSourceName)
            .AddAspNetCoreInstrumentation(opt => opt.RecordException = true)
            .AddHttpClientInstrumentation()
            .AddSource("Npgsql")
            .AddSource(TicketingTelemetry.RedisSourceName));

    // 3. Health Checks (Database, Redis, Hangfire, Storage)
    builder.Services.AddHealthChecks()
        .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"])
        .AddCheck<RedisHealthCheck>("redis", tags: ["ready"])
        .AddCheck<HangfireHealthCheck>("hangfire", tags: ["ready"])
        .AddCheck<StorageHealthCheck>("storage", tags: ["ready"]);

    // 4. CORS Yapılandırması
    const string corsPolicyName = "AllowFrontendApps";
    builder.Services.AddCors(options =>
    {
        options.AddPolicy(corsPolicyName, policy =>
        {
            var configuredOrigins = builder.Configuration["Cors:AllowedOrigins"];
            var origins = string.IsNullOrWhiteSpace(configuredOrigins)
                ? new[] { "http://localhost:3000", "http://localhost:5173" }
                : configuredOrigins
                    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Select(o => o.TrimEnd('/'))
                    .Concat(new[] { "http://localhost:3000", "http://localhost:5173" })
                    .Distinct()
                    .ToArray();

            policy.WithOrigins(origins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        });
    });

    // 5. ASP.NET Core 9 Rate Limiter
    static string ResolveClientIp(HttpContext httpContext)
    {
        var forwardedFor = httpContext.Request.Headers["X-Forwarded-For"].FirstOrDefault();
        if (!string.IsNullOrWhiteSpace(forwardedFor))
        {
            var firstIp = forwardedFor
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(firstIp))
                return firstIp;
        }

        return httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous";
    }

    static string ResolveUserOrIpPartitionKey(HttpContext httpContext)
    {
        var userId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? httpContext.User.FindFirstValue("sub");

        return !string.IsNullOrWhiteSpace(userId)
            ? $"user:{userId}"
            : $"ip:{ResolveClientIp(httpContext)}";
    }

    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.OnRejected = async (context, token) =>
        {
            context.HttpContext.Response.ContentType = "application/problem+json";
            await context.HttpContext.Response.WriteAsJsonAsync(new
            {
                type = "https://tools.ietf.org/html/rfc6585#section-4",
                title = "Too Many Requests",
                status = StatusCodes.Status429TooManyRequests,
                detail = "İstek limiti aşıldı. Lütfen bir süre sonra tekrar deneyin."
            }, cancellationToken: token);
        };

        options.AddPolicy("auth-policy", httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: $"ip:{ResolveClientIp(httpContext)}",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = builder.Configuration.GetValue("RateLimiting:OverrideLimit", 15),
                    Window = TimeSpan.FromMinutes(1),
                    QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                    QueueLimit = 0
                }));

        options.AddPolicy("reservation-policy", httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: ResolveUserOrIpPartitionKey(httpContext),
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = builder.Configuration.GetValue("RateLimiting:OverrideLimit", 20),
                    Window = TimeSpan.FromMinutes(1),
                    QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                    QueueLimit = 0
                }));

        options.AddPolicy("payment-policy", httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: ResolveUserOrIpPartitionKey(httpContext),
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = builder.Configuration.GetValue("RateLimiting:OverrideLimit", 30),
                    Window = TimeSpan.FromMinutes(1),
                    QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                    QueueLimit = 0
                }));

        options.AddPolicy("search-policy", httpContext =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: $"ip:{ResolveClientIp(httpContext)}",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = builder.Configuration.GetValue("RateLimiting:OverrideLimit", 30),
                    Window = TimeSpan.FromMinutes(1),
                    QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                    QueueLimit = 0
                }));
    });

    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddSwaggerGen(c =>
    {
        c.SwaggerDoc("v1", new OpenApiInfo
        {
            Title = "Biletliyoz API",
            Version = "v1",
            Description = """
                Etkinlik, Biletleme ve Koltuk Rezervasyon Sistemi REST API (Onion Architecture + CQRS).

                ### API Versiyonlama
                Tüm uç noktalar URI tabanlı versiyonlama kullanır: `/api/v1/...`.

                ### Kimlik Doğrulama & Yetkilendirme
                - **Bearer JWT:** `Authorization: Bearer {accessToken}`
                - **Roller / Policy'ler:** `Customer`, `OrganizerOnly` (Organizer + Admin), `AdminOnly`

                ### Standartlar
                - **Hata Modeli:** RFC 7807 `application/problem+json` (Problem Details)
                - **Pagination:** `Items`, `PageNumber`, `PageSize`, `TotalCount`, `TotalPages`, `HasPreviousPage`, `HasNextPage`
                - **Idempotency:** Rezervasyon ve ödeme uçlarında `Idempotency-Key` başlığı desteklenir.
                - **İzlenebilirlik:** Her istekte `X-Correlation-ID` başlığı kabul edilir/döndürülür.
                """
        });

        c.OperationFilter<TicketingSwaggerOperationFilter>();

        foreach (var xmlFile in Directory.GetFiles(AppContext.BaseDirectory, "Ticketing.*.xml"))
        {
            c.IncludeXmlComments(xmlFile, includeControllerXmlComments: true);
        }

        c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
        {
            Description = "JWT Authorization header using the Bearer scheme. Example: \"Bearer {token}\"",
            Name = "Authorization",
            In = ParameterLocation.Header,
            Type = SecuritySchemeType.ApiKey,
            Scheme = "Bearer"
        });

        c.AddSecurityRequirement(new OpenApiSecurityRequirement
        {
            {
                new OpenApiSecurityScheme
                {
                    Reference = new OpenApiReference
                    {
                        Type = ReferenceType.SecurityScheme,
                        Id = "Bearer"
                    }
                },
                Array.Empty<string>()
            }
        });
    });

    builder.Services.AddProblemDetails();

    builder.Services.AddHangfire(config => config
        .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
        .UseSimpleAssemblyNameTypeSerializer()
        .UseRecommendedSerializerSettings()
        .UsePostgreSqlStorage(
            options => options.UseNpgsqlConnection(connectionString),
            new PostgreSqlStorageOptions { QueuePollInterval = TimeSpan.FromSeconds(2) }));

    builder.Services.AddHangfireServer();

    var jwtSettings = builder.Configuration.GetSection(JwtSettings.SectionName).Get<JwtSettings>()
        ?? throw new InvalidOperationException("JwtSettings yapılandırması bulunamadı.");

    builder.Services
        .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = jwtSettings.Issuer,
                ValidAudience = jwtSettings.Audience,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.Secret))
            };
            options.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    var sub = context.Principal?.FindFirstValue(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub)
                              ?? context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
                    var tokenStamp = context.Principal?.FindFirstValue(JwtProvider.PasswordStampClaimType);

                    if (!Guid.TryParse(sub, out var userId) || string.IsNullOrWhiteSpace(tokenStamp))
                    {
                        context.Fail("Oturum geçersiz.");
                        return;
                    }

                    var db = context.HttpContext.RequestServices.GetRequiredService<IAppDbContext>();
                    var currentHash = await db.Users
                        .AsNoTracking()
                        .Where(u => u.Id == userId)
                        .Select(u => u.PasswordHash)
                        .SingleOrDefaultAsync(context.HttpContext.RequestAborted);

                    if (currentHash is null ||
                        !string.Equals(JwtProvider.ComputePasswordStamp(currentHash), tokenStamp, StringComparison.Ordinal))
                    {
                        context.Fail("Parola değiştirildiği için oturum sonlandırıldı.");
                    }
                }
            };
        });

    Ticketing.Application.DependencyInjection.AddApplication(builder.Services);

    builder.Services.AddAuthorization(options =>
    {
        options.AddPolicy(Policies.AdminOnly, policy =>
            policy.RequireRole(nameof(UserRole.Admin)));

        options.AddPolicy(Policies.OrganizerOnly, policy =>
            policy.RequireRole(nameof(UserRole.Organizer), nameof(UserRole.Admin)));
    });

    var app = builder.Build();

    var forwardedHeadersOptions = new ForwardedHeadersOptions
    {
        ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
    };
    forwardedHeadersOptions.KnownNetworks.Clear();
    forwardedHeadersOptions.KnownProxies.Clear();
    app.UseForwardedHeaders(forwardedHeadersOptions);

    app.UseMiddleware<CorrelationIdMiddleware>();
    app.UseSerilogRequestLogging();
    app.UseMiddleware<ExceptionHandlingMiddleware>();
    app.UseMiddleware<SecurityHeadersMiddleware>();

    app.UseCors(corsPolicyName);

    if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("SeedOnStartup", true))
    {
        await DbSeeder.SeedAsync(app.Services);
    }

    if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("EnableSwagger", false))
    {
        app.UseSwagger();
        app.UseSwaggerUI(c =>
        {
            c.SwaggerEndpoint("/swagger/v1/swagger.json", "Biletliyoz API v1");
        });
        app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();
    }

    if (app.Environment.IsDevelopment())
    {
        app.UseHangfireDashboard("/hangfire");
    }

    app.UseAuthentication();
    app.UseAuthorization();
    app.UseRateLimiter();

    static Task WriteHealthResponse(HttpContext ctx, HealthReport report)
    {
        ctx.Response.ContentType = "application/json; charset=utf-8";
        var payload = new
        {
            status = report.Status.ToString(),
            totalDurationMs = Math.Round(report.TotalDuration.TotalMilliseconds, 2),
            checks = report.Entries.Select(e => new
            {
                name = e.Key,
                status = e.Value.Status.ToString(),
                description = e.Value.Description,
                durationMs = Math.Round(e.Value.Duration.TotalMilliseconds, 2)
            })
        };
        return ctx.Response.WriteAsync(JsonSerializer.Serialize(payload));
    }

    app.MapHealthChecks("/health", new HealthCheckOptions { ResponseWriter = WriteHealthResponse });
    app.MapHealthChecks("/health/ready", new HealthCheckOptions
    {
        Predicate = check => check.Tags.Contains("ready"),
        ResponseWriter = WriteHealthResponse
    });
    app.MapHealthChecks("/health/live", new HealthCheckOptions
    {
        Predicate = _ => false,
        ResponseWriter = WriteHealthResponse
    });

    app.MapControllers();
    app.MapHub<SeatHub>("/hubs/seats");

    var recurringJobs = app.Services.GetRequiredService<IRecurringJobManager>();
    recurringJobs.AddOrUpdate<IOutboxProcessor>(
        "process-outbox-messages",
        job => job.ProcessPendingMessagesAsync(CancellationToken.None),
        "*/15 * * * * *");

    recurringJobs.AddOrUpdate<IReservationExpirationJob>(
        "expire-pending-reservations",
        job => job.ExpirePendingReservationsAsync(CancellationToken.None),
        "*/15 * * * * *");

    recurringJobs.AddOrUpdate<IUpcomingEventReminderJob>(
        "upcoming-event-reminders",
        job => job.SendUpcomingRemindersAsync(CancellationToken.None),
        Cron.Hourly);

    recurringJobs.AddOrUpdate<IDailySalesSummaryJob>(
        "daily-sales-summary",
        job => job.GenerateDailySummaryAsync(CancellationToken.None),
        Cron.Daily);

    app.Run();
}
catch (Exception ex)
{
    Log.Fatal(ex, "Uygulama beklenmeyen bir hata nedeniyle sonlandı.");
}
finally
{
    Log.CloseAndFlush();
}




public partial class Program { }



