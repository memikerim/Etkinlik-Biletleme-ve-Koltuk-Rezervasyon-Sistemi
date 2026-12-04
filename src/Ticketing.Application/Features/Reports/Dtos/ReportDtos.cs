namespace Ticketing.Application.Features.Reports.Dtos;

public record DailySalesPointDto(string Date, int TicketCount, decimal Revenue);
public record CategoryOccupancyDto(string Category, int TotalSeats, int SoldSeats, double OccupancyRate);
public record NamedCountDto(string Name, int Count);

public record RevenueByEventDto(
    Guid EventId,
    string EventTitle,
    string Category,
    int TicketsSold,
    decimal TotalRevenue);

public record OrganizerDashboardDto(
    int TotalEvents,
    int PublishedEvents,
    int TotalTicketsSold,
    decimal TotalRevenue,
    int RefundedTickets,
    double AverageOccupancyRate,
    string? TopSellingTicketType,
    List<DailySalesPointDto> DailySales,
    List<RevenueByEventDto> RevenueByEvent,
    List<CategoryOccupancyDto> CategoryOccupancies);

public record AdminDashboardDto(
    int TotalUsers,
    int TotalOrganizers,
    int TotalEvents,
    int ActivePublishedSessions,
    decimal TotalTransactionVolume,
    int CancelledEvents,
    double FailedPaymentRate,
    List<NamedCountDto> TopCities,
    List<NamedCountDto> TopCategories,
    int FailedOutboxCount);

public record SalesSummaryDto(
    DateTime? FromDate,
    DateTime? ToDate,
    int TotalSuccessfulPayments,
    int TotalTicketsSold,
    decimal TotalRevenue,
    int TotalRefundedPayments,
    decimal TotalRefundedAmount,
    List<DailySalesPointDto> DailyBreakdown);

public record EventOccupancyDto(
    Guid EventId,
    string EventTitle,
    int SessionCount,
    int TotalCapacity,
    int SoldSeats,
    double OccupancyRate);

public record TicketTypeSalesDto(
    string TicketTypeName,
    int TicketsSold,
    decimal TotalRevenue);

public record PaymentStatusSummaryDto(
    string Status,
    int Count,
    decimal TotalAmount);

public record ExportReportRequest(
    string ReportType = "sales-summary",
    string Format = "csv");

public record ExportReportResponse(
    Guid ExportId,
    string ReportType,
    string Format,
    string Status,
    string Message);
