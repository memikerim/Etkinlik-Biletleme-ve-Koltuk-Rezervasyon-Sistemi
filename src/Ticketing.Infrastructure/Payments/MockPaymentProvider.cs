using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Payments;

public sealed class MockPaymentProvider : IPaymentService
{
    public string ProviderName => "Mock";

    public Task<PaymentProviderResult> CreatePaymentAsync(
        PaymentProviderRequest request,
        CancellationToken cancellationToken = default)
    {
        var reference = $"MOCK-{Guid.NewGuid().ToString("N")[..12].ToUpperInvariant()}";
        return Task.FromResult(new PaymentProviderResult(true, reference));
    }

    public Task<PaymentProviderResult> VerifyPaymentAsync(
        string providerReference,
        CancellationToken cancellationToken = default)
    {
        return Task.FromResult(new PaymentProviderResult(true, providerReference));
    }

    public Task<PaymentProviderResult> RefundPaymentAsync(
        string providerReference,
        decimal amount,
        CancellationToken cancellationToken = default)
    {
        var refundRef = $"REF-{providerReference}";
        return Task.FromResult(new PaymentProviderResult(true, refundRef));
    }

    public Task<PaymentProviderResult> CancelPaymentAsync(
        string providerReference,
        CancellationToken cancellationToken = default)
    {
        return Task.FromResult(new PaymentProviderResult(true, providerReference));
    }
}
