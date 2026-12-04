namespace Ticketing.Application.Abstractions;

public interface IReportExportJob
{
    Task GenerateCsvReportAsync(
        Guid exportId,
        Guid requestedByUserId,
        bool isAdmin,
        string reportType,
        CancellationToken cancellationToken = default);
}

public interface IReportExportScheduler
{
    void EnqueueCsvReport(Guid exportId, Guid requestedByUserId, bool isAdmin, string reportType);
}
