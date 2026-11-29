namespace Ticketing.Application.Features.Events.Dtos;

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
