using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Common.Security;
using Ticketing.Application.Features.Reports.Commands.ExportReport;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Application.Features.Reports.Queries.GetAdminDashboard;
using Ticketing.Application.Features.Reports.Queries.GetEventOccupancy;
using Ticketing.Application.Features.Reports.Queries.GetOrganizerDashboard;
using Ticketing.Application.Features.Reports.Queries.GetPaymentStatuses;
using Ticketing.Application.Features.Reports.Queries.GetRevenueByEvent;
using Ticketing.Application.Features.Reports.Queries.GetSalesSummary;
using Ticketing.Application.Features.Reports.Queries.GetTicketTypeSales;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/reports")]
[Authorize(Policy = Policies.OrganizerOnly)]
public class ReportsController : BaseApiController
{
    private readonly ISender _sender;

    public ReportsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpGet("organizer-dashboard")]
    public async Task<ActionResult<OrganizerDashboardDto>> GetOrganizerDashboard(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var result = await _sender.Send(new GetOrganizerDashboardQuery(userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [Authorize(Policy = Policies.AdminOnly)]
    [HttpGet("admin-dashboard")]
    public async Task<ActionResult<AdminDashboardDto>> GetAdminDashboard(CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetAdminDashboardQuery(), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("sales-summary")]
    public async Task<ActionResult<SalesSummaryDto>> GetSalesSummary(
        [FromQuery] DateTime? fromDate,
        [FromQuery] DateTime? toDate,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var result = await _sender.Send(new GetSalesSummaryQuery(userId.Value, IsAdmin(), fromDate, toDate), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("event-occupancy")]
    public async Task<ActionResult<List<EventOccupancyDto>>> GetEventOccupancy(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var result = await _sender.Send(new GetEventOccupancyQuery(userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("revenue-by-event")]
    public async Task<ActionResult<List<RevenueByEventDto>>> GetRevenueByEvent(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var result = await _sender.Send(new GetRevenueByEventQuery(userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("ticket-type-sales")]
    public async Task<ActionResult<List<TicketTypeSalesDto>>> GetTicketTypeSales(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var result = await _sender.Send(new GetTicketTypeSalesQuery(userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpGet("payment-statuses")]
    public async Task<ActionResult<List<PaymentStatusSummaryDto>>> GetPaymentStatuses(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var result = await _sender.Send(new GetPaymentStatusesQuery(userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("export")]
    public async Task<ActionResult<ExportReportResponse>> ExportReport(
        [FromBody] ExportReportRequest? request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var command = new ExportReportCommand(
            userId.Value,
            IsAdmin(),
            request?.ReportType ?? "sales-summary",
            request?.Format ?? "csv");

        var result = await _sender.Send(command, cancellationToken);
        return result.IsSuccess ? Accepted(result.Value) : HandleFailure(result);
    }
}
