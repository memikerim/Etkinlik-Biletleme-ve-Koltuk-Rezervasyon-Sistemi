using Ticketing.Infrastructure.Observability;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Infrastructure.BackgroundJobs;

public sealed class UpcomingEventReminderJob : IUpcomingEventReminderJob
{
    private readonly IAppDbContext _context;
    private readonly ILogger<UpcomingEventReminderJob> _logger;

    public UpcomingEventReminderJob(IAppDbContext context, ILogger<UpcomingEventReminderJob> logger)
    {
        _context = context;
        _logger = logger;
    }

    [DisableConcurrentExecution(timeoutInSeconds: 120)]
    public async Task SendUpcomingRemindersAsync(CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.BackgroundJobs.StartActivity("UpcomingEventReminderJob.SendUpcomingReminders");
        var now = DateTime.UtcNow;
        var next24Hours = now.AddHours(24);

        var upcomingSessions = await _context.EventSessions
            .AsNoTracking()
            .Include(s => s.Event)
            .Where(s => s.Status == SessionStatus.Published && s.StartTime > now && s.StartTime <= next24Hours)
            .ToListAsync(cancellationToken);

        if (upcomingSessions.Count == 0)
            return;

        var addedCount = 0;
        foreach (var session in upcomingSessions)
        {
            var marker = session.Id.ToString();
            var alreadyQueued = await _context.OutboxMessages.AnyAsync(
                m => m.Type == "UpcomingEventReminder" && m.Payload.Contains(marker),
                cancellationToken);

            if (alreadyQueued)
                continue;

            var ticketHolderCount = await _context.Tickets.CountAsync(
                t => t.SessionId == session.Id && t.Status == TicketStatus.Active,
                cancellationToken);

            if (ticketHolderCount == 0)
                continue;

            _context.OutboxMessages.Add(OutboxMessage.Create("UpcomingEventReminder", new
            {
                SessionId = session.Id,
                EventTitle = session.Event.Title,
                StartTime = session.StartTime,
                ActiveTicketCount = ticketHolderCount
            }));
            addedCount++;
        }

        if (addedCount > 0)
        {
            await _context.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("{Count} adet yaklaşan oturum için hatırlatma Outbox kaydı eklendi.", addedCount);
        }
    }
}


