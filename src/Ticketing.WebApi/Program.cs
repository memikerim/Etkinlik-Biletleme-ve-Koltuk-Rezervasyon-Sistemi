using Ticketing.WebApi.Hubs;
using Ticketing.WebApi.Services;
using System.Text;
using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Common.Security;
using Ticketing.Domain.Enums;
using Ticketing.Infrastructure;
using Ticketing.Infrastructure.Security;
using Ticketing.Persistence;
using Ticketing.Persistence.Seed;
using Ticketing.WebApi.Middlewares;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.AddScoped<ISeatRealtimeNotifier, SignalRSeatRealtimeNotifier>();
builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Biletleme Sistemi API",
        Version = "v1"
    });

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

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("DefaultConnection bağlantı dizesi bulunamadı.");

builder.Services.AddPersistence(connectionString);
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services.AddHangfire(config => config
    .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
    .UseSimpleAssemblyNameTypeSerializer()
    .UseRecommendedSerializerSettings()
    .UsePostgreSqlStorage(options => options.UseNpgsqlConnection(connectionString)));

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

app.UseMiddleware<ExceptionHandlingMiddleware>();

if (app.Environment.IsDevelopment())
{
    await DbSeeder.SeedAsync(app.Services);
    app.UseSwagger(c => c.SerializeAsV2 = true);
    app.UseSwaggerUI(c =>
    {
        c.SwaggerEndpoint("./v1/swagger.json", "Biletleme Sistemi API v1");
    });
    app.UseHangfireDashboard("/hangfire");
}

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHub<SeatHub>("/hubs/seats");

var recurringJobs = app.Services.GetRequiredService<IRecurringJobManager>();
recurringJobs.AddOrUpdate<IOutboxProcessor>(
    "process-outbox-messages",
    job => job.ProcessPendingMessagesAsync(CancellationToken.None),
    Cron.Minutely);

recurringJobs.AddOrUpdate<IReservationExpirationJob>(
    "expire-pending-reservations",
    job => job.ExpirePendingReservationsAsync(CancellationToken.None),
    Cron.Minutely);

recurringJobs.AddOrUpdate<IUpcomingEventReminderJob>(
    "upcoming-event-reminders",
    job => job.SendUpcomingRemindersAsync(CancellationToken.None),
    Cron.Hourly);

recurringJobs.AddOrUpdate<IDailySalesSummaryJob>(
    "daily-sales-summary",
    job => job.GenerateDailySummaryAsync(CancellationToken.None),
    Cron.Daily);

app.Run();

