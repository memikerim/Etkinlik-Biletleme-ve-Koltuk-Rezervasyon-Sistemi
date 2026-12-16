namespace Ticketing.Application.Features.Payments.Dtos;

public record CreatePaymentRequest(
    Guid ReservationId,
    string Provider = "Mock",
    string? CardHolderName = null,
    string? CardNumber = null,
    string? Expiry = null,
    string? Cvc = null);

public record FailPaymentRequest(string? Reason = null);

public record ConfirmPaymentRequest(
    Guid ReservationId,
    bool SimulateFailure = false);

public record IssuedTicketDto(
    Guid TicketId,
    string TicketCode,
    string QrCode,
    string RowNumber,
    int SeatNumber,
    decimal FinalPrice,
    string Status,
    DateTime IssuedAt);

public record PaymentDetailDto(
    Guid PaymentId,
    Guid ReservationId,
    decimal Amount,
    string Currency,
    string ProviderName,
    string ProviderReference,
    string Status,
    DateTime? PaidAt,
    DateTime? RefundedAt,
    string? FailureReason,
    List<IssuedTicketDto> Tickets);

public record PaymentConfirmationResponse(
    Guid PaymentId,
    Guid ReservationId,
    decimal Amount,
    string ProviderReference,
    string Status,
    List<IssuedTicketDto> Tickets);
