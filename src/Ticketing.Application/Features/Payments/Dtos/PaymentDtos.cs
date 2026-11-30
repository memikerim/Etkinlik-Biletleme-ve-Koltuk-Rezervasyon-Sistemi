namespace Ticketing.Application.Features.Payments.Dtos;

public record ConfirmPaymentRequest(
    Guid ReservationId,
    bool SimulateFailure = false);

public record IssuedTicketDto(
    Guid TicketId,
    string TicketCode,
    string RowNumber,
    int SeatNumber,
    decimal FinalPrice,
    string Status,
    DateTime IssuedAt);

public record PaymentConfirmationResponse(
    Guid PaymentId,
    Guid ReservationId,
    decimal Amount,
    string ProviderReference,
    string Status,
    List<IssuedTicketDto> Tickets);
