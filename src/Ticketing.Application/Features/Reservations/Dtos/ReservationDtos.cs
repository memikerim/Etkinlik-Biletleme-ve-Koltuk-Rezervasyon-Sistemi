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

public record ExtendReservationResponse(
    Guid ReservationId,
    DateTime ExpiresAt,
    int ExtensionCount,
    int RemainingExtensions);

public record SeatAvailabilityItemDto(
    Guid SeatId,
    string RowNumber,
    int SeatNumber,
    string Category,
    decimal Price,
    string Status);

public record SessionSeatAvailabilityResponse(
    Guid SessionId,
    string EventTitle,
    string HallName,
    DateTime StartTime,
    int TotalSeats,
    int AvailableCount,
    int LockedCount,
    int SoldCount,
    int InactiveCount,
    List<SeatAvailabilityItemDto> Seats,
    int CurrentUserActiveSeatCount = 0);
