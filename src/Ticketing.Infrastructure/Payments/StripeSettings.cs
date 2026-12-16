namespace Ticketing.Infrastructure.Payments;

public sealed class StripeSettings
{
    public const string SectionName = "Stripe";

    public string? SecretKey { get; set; }
    public string BaseUrl { get; set; } = "https://api.stripe.com/";
}
