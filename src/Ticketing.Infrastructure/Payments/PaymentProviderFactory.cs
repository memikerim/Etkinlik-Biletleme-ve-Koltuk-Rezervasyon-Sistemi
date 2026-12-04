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
        var target = string.IsNullOrWhiteSpace(providerName) ? "Mock" : providerName.Trim();

        return _providers.FirstOrDefault(p => p.ProviderName.Equals(target, StringComparison.OrdinalIgnoreCase))
            ?? _providers.First(p => p.ProviderName.Equals("Mock", StringComparison.OrdinalIgnoreCase));
    }
}
