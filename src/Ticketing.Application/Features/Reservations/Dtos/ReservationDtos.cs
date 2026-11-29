namespace Ticketing.Application.Features.Reservations.Dtos;

public record CreateReservationRequest(Guid SessionId, List<Guid> SeatIds);

public record ReservationItemDto(
    Guid SeatId,
    string RowNumber,
    int SeatNumber,
    string Category,
    decimal Price);

public record ReservationResponse(
    Guid ReservationId,
    Guid SessionId,
    string EventTitle,
    DateTime SessionStartTime,
    string Status,
    DateTime ExpiresAt,
    decimal TotalPrice,
    List<ReservationItemDto> Items);
