using FluentValidation;
using MediatR;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reports.Commands.ExportReport;

public sealed record ExportReportCommand(
    Guid UserId,
    bool IsAdmin,
    string ReportType,
    string Format) : IRequest<Result<ExportReportResponse>>;

public sealed class ExportReportCommandValidator : AbstractValidator<ExportReportCommand>
{
    private static readonly string[] AllowedFormats = ["csv"];
    private static readonly string[] AllowedTypes =
        ["sales-summary", "revenue-by-event", "event-occupancy", "ticket-type-sales"];

    public ExportReportCommandValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();

        RuleFor(x => x.Format)
            .NotEmpty()
            .Must(f => AllowedFormats.Contains(f.Trim().ToLowerInvariant()))
            .WithMessage("Şu an yalnızca 'csv' formatı desteklenmektedir.");

        RuleFor(x => x.ReportType)
            .NotEmpty()
            .Must(t => AllowedTypes.Contains(t.Trim().ToLowerInvariant()))
            .WithMessage("Geçersiz rapor türü. Desteklenenler: sales-summary, revenue-by-event, event-occupancy, ticket-type-sales.");
    }
}

public sealed class ExportReportCommandHandler
    : IRequestHandler<ExportReportCommand, Result<ExportReportResponse>>
{
    private readonly IReportExportScheduler _scheduler;

    public ExportReportCommandHandler(IReportExportScheduler scheduler)
    {
        _scheduler = scheduler;
    }

    public Task<Result<ExportReportResponse>> Handle(
        ExportReportCommand request,
        CancellationToken cancellationToken)
    {
        var exportId = Guid.NewGuid();
        var reportType = request.ReportType.Trim().ToLowerInvariant();
        var format = request.Format.Trim().ToLowerInvariant();

        _scheduler.EnqueueCsvReport(exportId, request.UserId, request.IsAdmin, reportType);

        return Task.FromResult(Result.Success(new ExportReportResponse(
            exportId,
            reportType,
            format,
            "Queued",
            "Rapor oluşturma işlemi arka planda başlatıldı. Tamamlandığında bildirim gönderilecektir.")));
    }
}
