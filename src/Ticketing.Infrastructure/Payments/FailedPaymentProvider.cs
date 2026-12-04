using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Payments;

public sealed class FailedPaymentProvider : IPaymentService
{
    public string ProviderName => "Failed";

    public Task<PaymentProviderResult> CreatePaymentAsync(
        PaymentProviderRequest request,
        CancellationToken cancellationToken = default)
    {
        var reference = $"FAIL-{Guid.NewGuid().ToString("N")[..12].ToUpperInvariant()}";
        return Task.FromResult(new PaymentProviderResult(true, reference));
    }

    public Task<PaymentProviderResult> VerifyPaymentAsync(
        string providerReference,
        CancellationToken cancellationToken = default)
    {
        return Task.FromResult(new PaymentProviderResult(
            false,
            providerReference,
            "Ödeme sağlayıcısı işlemi reddetti (yetersiz bakiye / kart reddi simülasyonu)."));
    }

    public Task<PaymentProviderResult> RefundPaymentAsync(
        string providerReference,
        decimal amount,
        CancellationToken cancellationToken = default)
    {
        return Task.FromResult(new PaymentProviderResult(
            false,
            providerReference,
            "Sağlayıcı iade işlemini reddetti."));
    }

    public Task<PaymentProviderResult> CancelPaymentAsync(
        string providerReference,
        CancellationToken cancellationToken = default)
    {
        return Task.FromResult(new PaymentProviderResult(true, providerReference));
    }
}
