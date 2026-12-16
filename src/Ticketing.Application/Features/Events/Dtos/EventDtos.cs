namespace Ticketing.Application.Features.Events.Dtos;

public record EventSummaryDto(
    Guid Id,
    string Title,
    string Category,
    int DurationMinutes,
    int MinimumAge,
    string? PosterUrl,
    string Status,
    int SessionCount)
{
    public DateTime? NextSessionDate { get; init; }
    public DateTime? NextSessionEndDate { get; init; }
    public bool IsOngoing { get; init; }
    public string? City { get; init; }
    public decimal? MinPrice { get; init; }
}

public record EventDetailDto(
    Guid Id,
    string Title,
    string Description,
    string Category,
    int DurationMinutes,
    int MinimumAge,
    string? PosterUrl,
    string Status,
    Guid? OrganizerId,
    List<EventSessionDto> Sessions);

public record EventSessionDto(
    Guid SessionId,
    Guid EventId,
    string EventTitle,
    string Category,
    int DurationMinutes,
    string VenueName,
    string City,
    string HallName,
    DateTime StartTime,
    DateTime EndTime,
    decimal BasePrice);

public record SeatMapItemDto(
    Guid SeatId,
    string RowNumber,
    int SeatNumber,
    string Category,
    decimal Price,
    bool IsAvailable);

public record SessionSeatMapResponse(
    Guid SessionId,
    string EventTitle,
    string HallName,
    DateTime StartTime,
    List<SeatMapItemDto> Seats);

public record CreateEventRequest(
    string Title,
    string Description,
    string Category,
    int DurationMinutes,
    int MinimumAge = 0,
    string? PosterUrl = null);

public record UpdateEventRequest(
    string Title,
    string Description,
    string Category,
    int DurationMinutes,
    int MinimumAge = 0,
    string? PosterUrl = null);

public record CreateEventSessionRequest(
    Guid HallId,
    DateTime StartTime,
    DateTime EndTime,
    decimal BasePrice);
