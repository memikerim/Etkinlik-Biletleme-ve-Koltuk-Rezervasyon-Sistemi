namespace Ticketing.Application.Abstractions;

public sealed record PaymentCardDetails(
    string? CardHolderName,
    string? CardNumber,
    string? Expiry,
    string? Cvc);

public sealed record PaymentProviderRequest(
    Guid ReservationId,
    Guid UserId,
    decimal Amount,
    string Currency,
    string? IdempotencyKey,
    PaymentCardDetails? Card = null);

public sealed record PaymentProviderResult(
    bool IsSuccess,
    string ProviderReference,
    string? ErrorMessage = null);

public interface IPaymentService
{
    string ProviderName { get; }
    Task<PaymentProviderResult> CreatePaymentAsync(PaymentProviderRequest request, CancellationToken cancellationToken = default);
    Task<PaymentProviderResult> VerifyPaymentAsync(string providerReference, CancellationToken cancellationToken = default);
    Task<PaymentProviderResult> RefundPaymentAsync(string providerReference, decimal amount, CancellationToken cancellationToken = default);
    Task<PaymentProviderResult> CancelPaymentAsync(string providerReference, CancellationToken cancellationToken = default);
}

public interface IPaymentProviderFactory
{
    IPaymentService GetProvider(string? providerName);
}
