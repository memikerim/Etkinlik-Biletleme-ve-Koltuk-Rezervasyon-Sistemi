namespace Ticketing.Application.Features.Tickets.Dtos;

public record MyTicketDto(
    Guid TicketId,
    string TicketCode,
    string EventTitle,
    string VenueName,
    string HallName,
    DateTime SessionStartTime,
    string RowNumber,
    int SeatNumber,
    decimal FinalPrice,
    string Status,
    DateTime IssuedAt,
    Guid PaymentId = default,
    string QrCode = "");

public record ValidateTicketResponse(
    string Message,
    string TicketCode,
    string EventTitle,
    string Seat,
    string Status);
