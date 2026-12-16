using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Payments;

public sealed class PaymentProviderFactory : IPaymentProviderFactory
{
    private readonly IEnumerable<IPaymentService> _providers;

    public PaymentProviderFactory(IEnumerable<IPaymentService> providers)
    {
        _providers = providers;
    }

    public IPaymentService GetProvider(string? providerName)
    {
        var raw = string.IsNullOrWhiteSpace(providerName) ? "Mock" : providerName.Trim();
        var target = raw.ToLowerInvariant() switch
        {
            "sandbox" or "stripe" or "stripetest" or "stripe_test" => "StripeTest",
            "failed" or "failedpaymentprovider" => "Failed",
            "mock" or "mockpaymentprovider" => "Mock",
            _ => raw
        };

        return _providers.FirstOrDefault(p => p.ProviderName.Equals(target, StringComparison.OrdinalIgnoreCase))
            ?? _providers.First(p => p.ProviderName.Equals("Mock", StringComparison.OrdinalIgnoreCase));
    }
}
