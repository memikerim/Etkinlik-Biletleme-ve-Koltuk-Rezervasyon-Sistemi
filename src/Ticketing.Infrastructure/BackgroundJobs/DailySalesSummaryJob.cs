using Ticketing.Infrastructure.Observability;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Infrastructure.BackgroundJobs;

public sealed class DailySalesSummaryJob : IDailySalesSummaryJob
{
    private readonly IAppDbContext _context;
    private readonly ILogger<DailySalesSummaryJob> _logger;

    public DailySalesSummaryJob(IAppDbContext context, ILogger<DailySalesSummaryJob> logger)
    {
        _context = context;
        _logger = logger;
    }

    [DisableConcurrentExecution(timeoutInSeconds: 120)]
    public async Task GenerateDailySummaryAsync(CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.BackgroundJobs.StartActivity("DailySalesSummaryJob.GenerateDailySummary");
        var dayStart = DateTime.UtcNow.Date.AddDays(-1);
        var dayEnd = DateTime.UtcNow.Date;

        var payments = await _context.Payments
            .AsNoTracking()
            .Where(p => p.Status == PaymentStatus.Success && p.PaidAt >= dayStart && p.PaidAt < dayEnd)
            .Select(p => new { p.Amount, TicketCount = p.Tickets.Count })
            .ToListAsync(cancellationToken);

        var totalRevenue = payments.Sum(p => p.Amount);
        var totalTickets = payments.Sum(p => p.TicketCount);

        _context.OutboxMessages.Add(OutboxMessage.Create("DailySalesSummary", new
        {
            Date = dayStart.ToString("yyyy-MM-dd"),
            SuccessfulPaymentCount = payments.Count,
            TotalTicketsSold = totalTickets,
            TotalRevenue = totalRevenue
        }));

        await _context.SaveChangesAsync(cancellationToken);
        _logger.LogInformation(
            "Günlük satış özeti oluşturuldu ({Date}): {Payments} ödeme, {Tickets} bilet, {Revenue} TRY.",
            dayStart.ToString("yyyy-MM-dd"), payments.Count, totalTickets, totalRevenue);
    }
}


