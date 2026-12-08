using Ticketing.Infrastructure.Observability;
using System.Globalization;
using System.Text;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Infrastructure.BackgroundJobs;

public sealed class ReportExportScheduler : IReportExportScheduler
{
    private readonly IBackgroundJobClient _backgroundJobs;

    public ReportExportScheduler(IBackgroundJobClient backgroundJobs)
    {
        _backgroundJobs = backgroundJobs;
    }

    public void EnqueueCsvReport(Guid exportId, Guid requestedByUserId, bool isAdmin, string reportType)
    {
        _backgroundJobs.Enqueue<IReportExportJob>(job =>
            job.GenerateCsvReportAsync(exportId, requestedByUserId, isAdmin, reportType, CancellationToken.None));
    }
}

public sealed class ReportExportJob : IReportExportJob
{
    private readonly IAppDbContext _context;
    private readonly ILogger<ReportExportJob> _logger;

    public ReportExportJob(IAppDbContext context, ILogger<ReportExportJob> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task GenerateCsvReportAsync(
        Guid exportId,
        Guid requestedByUserId,
        bool isAdmin,
        string reportType,
        CancellationToken cancellationToken = default)
    {
        using var activity = TicketingTelemetry.BackgroundJobs.StartActivity("ReportExportJob.GenerateCsvReport");
        var exportDir = Path.Combine(AppContext.BaseDirectory, "exports");
        Directory.CreateDirectory(exportDir);

        var safeType = string.IsNullOrWhiteSpace(reportType) ? "sales-summary" : reportType.Trim().ToLowerInvariant();
        var fileName = $"{safeType}-{exportId:N}.csv";
        var filePath = Path.Combine(exportDir, fileName);

        var sb = new StringBuilder();
        sb.AppendLine("EventTitle,Category,TicketsSold,TotalRevenueTRY");

        var eventsQuery = _context.Events.AsNoTracking();
        if (!isAdmin)
            eventsQuery = eventsQuery.Where(e => e.OrganizerId == requestedByUserId);

        var rows = await eventsQuery
            .Select(e => new
            {
                e.Title,
                e.Category,
                Sold = e.EventSessions.SelectMany(s => s.Tickets)
                    .Count(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used),
                Revenue = e.EventSessions.SelectMany(s => s.Tickets)
                    .Where(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used)
                    .Sum(t => (decimal?)t.FinalPrice) ?? 0m
            })
            .ToListAsync(cancellationToken);

        foreach (var row in rows)
        {
            var title = row.Title.Replace("\"", "\"\"");
            var category = row.Category.Replace("\"", "\"\"");
            sb.AppendLine($"\"{title}\",\"{category}\",{row.Sold},{row.Revenue.ToString("F2", CultureInfo.InvariantCulture)}");
        }

        await File.WriteAllTextAsync(filePath, sb.ToString(), Encoding.UTF8, cancellationToken);

        _context.OutboxMessages.Add(OutboxMessage.Create("ReportExportReady", new
        {
            ExportId = exportId,
            RequestedByUserId = requestedByUserId,
            ReportType = safeType,
            FileName = fileName,
            RowCount = rows.Count,
            GeneratedAt = DateTime.UtcNow
        }));

        await _context.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("CSV raporu üretildi -> {FileName} ({RowCount} satır)", fileName, rows.Count);
    }
}


