using System.Globalization;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Payments;

public sealed class StripeTestPaymentProvider : IPaymentService
{
    private const string SandboxPrefix = "pi_sandbox_";
    private const string SandboxDeclinedPrefix = "pi_sandbox_declined_";
    private const string SandboxInsufficientPrefix = "pi_sandbox_insuff_";
    private const string SandboxExpiredPrefix = "pi_sandbox_expired_";

    private static readonly HttpClient SharedHttpClient = new()
    {
        BaseAddress = new Uri("https://api.stripe.com/"),
        Timeout = TimeSpan.FromSeconds(15)
    };

    private readonly StripeSettings _settings;
    private readonly ILogger<StripeTestPaymentProvider> _logger;
    private readonly HttpClient _httpClient;

    public StripeTestPaymentProvider(
        IOptions<StripeSettings> options,
        ILogger<StripeTestPaymentProvider> logger,
        HttpClient? httpClient = null)
    {
        _settings = options.Value;
        _logger = logger;
        _httpClient = httpClient ?? SharedHttpClient;
    }

    public string ProviderName => "StripeTest";

    private string? ResolveTestSecretKey()
    {
        var configured = !string.IsNullOrWhiteSpace(_settings.SecretKey)
            ? _settings.SecretKey.Trim()
            : Environment.GetEnvironmentVariable("STRIPE_SECRET_KEY")?.Trim();

        if (string.IsNullOrWhiteSpace(configured))
            return null;

        if (!configured.StartsWith("sk_test_", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogWarning("Stripe SecretKey 'sk_test_' ile başlamadığı için güvenlik amacıyla yerleşik Sandbox moduna düşüldü.");
            return null;
        }

        return configured;
    }

    public async Task<PaymentProviderResult> CreatePaymentAsync(
        PaymentProviderRequest request,
        CancellationToken cancellationToken = default)
    {
        string? normalizedDigits = null;

        if (request.Card is not null)
        {
            var validationError = ValidateCard(request.Card, out normalizedDigits);
            if (validationError is not null)
                return new PaymentProviderResult(false, string.Empty, validationError);
        }

        var secretKey = ResolveTestSecretKey();
        if (secretKey is null)
        {
            var sandboxRef = BuildSandboxReference(normalizedDigits);
            return new PaymentProviderResult(true, sandboxRef);
        }

        return await CreateStripePaymentIntentAsync(request, secretKey, normalizedDigits, cancellationToken);
    }

    public async Task<PaymentProviderResult> VerifyPaymentAsync(
        string providerReference,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(providerReference))
            return new PaymentProviderResult(false, string.Empty, "Ödeme referans numarası bulunamadı.");

        if (providerReference.StartsWith(SandboxPrefix, StringComparison.OrdinalIgnoreCase))
            return VerifySandboxPayment(providerReference);

        var secretKey = ResolveTestSecretKey();
        if (secretKey is null)
            return new PaymentProviderResult(false, providerReference, "Stripe Test SecretKey tanımlı olmadığı için harici referans doğrulanamadı.");

        return await VerifyAndConfirmStripePaymentIntentAsync(providerReference, secretKey, cancellationToken);
    }

    public async Task<PaymentProviderResult> RefundPaymentAsync(
        string providerReference,
        decimal amount,
        CancellationToken cancellationToken = default)
    {
        if (providerReference.StartsWith(SandboxPrefix, StringComparison.OrdinalIgnoreCase))
        {
            var token = Guid.NewGuid().ToString("N")[..12];
            return new PaymentProviderResult(true, $"re_sandbox_{token}");
        }

        var secretKey = ResolveTestSecretKey();
        if (secretKey is null)
        {
            var token = Guid.NewGuid().ToString("N")[..12];
            return new PaymentProviderResult(true, $"re_sandbox_{token}");
        }

        var minorAmount = Math.Max(1L, (long)Math.Round(amount * 100m, MidpointRounding.AwayFromZero));
        using var message = new HttpRequestMessage(HttpMethod.Post, "v1/refunds");
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);
        message.Content = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["payment_intent"] = providerReference,
            ["amount"] = minorAmount.ToString(CultureInfo.InvariantCulture)
        });

        try
        {
            using var response = await _httpClient.SendAsync(message, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                var errorMessage = ExtractStripeError(body) ?? "Stripe Test API iade işlemini reddetti.";
                return new PaymentProviderResult(false, providerReference, errorMessage);
            }

            using var doc = JsonDocument.Parse(body);
            var refundId = doc.RootElement.TryGetProperty("id", out var idProp)
                ? idProp.GetString() ?? providerReference
                : providerReference;

            return new PaymentProviderResult(true, refundId);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Stripe Test API iade çağrısı başarısız oldu -> Ref: {ProviderReference}", providerReference);
            return new PaymentProviderResult(false, providerReference, "Stripe Test API bağlantı hatası nedeniyle iade tamamlanamadı.");
        }
    }

    public async Task<PaymentProviderResult> CancelPaymentAsync(
        string providerReference,
        CancellationToken cancellationToken = default)
    {
        if (providerReference.StartsWith(SandboxPrefix, StringComparison.OrdinalIgnoreCase))
            return new PaymentProviderResult(true, providerReference);

        var secretKey = ResolveTestSecretKey();
        if (secretKey is null)
            return new PaymentProviderResult(true, providerReference);

        using var message = new HttpRequestMessage(HttpMethod.Post, $"v1/payment_intents/{Uri.EscapeDataString(providerReference)}/cancel");
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

        try
        {
            using var response = await _httpClient.SendAsync(message, cancellationToken);
            return new PaymentProviderResult(true, providerReference);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Stripe Test API iptal çağrısı sırasında hata oluştu -> Ref: {ProviderReference}", providerReference);
            return new PaymentProviderResult(false, providerReference, "Stripe ödeme iptali sırasında bağlantı hatası oluştu.");
        }
    }

    private async Task<PaymentProviderResult> CreateStripePaymentIntentAsync(
        PaymentProviderRequest request,
        string secretKey,
        string? normalizedCardDigits,
        CancellationToken cancellationToken)
    {
        var minorAmount = Math.Max(50L, (long)Math.Round(request.Amount * 100m, MidpointRounding.AwayFromZero));
        var currency = string.IsNullOrWhiteSpace(request.Currency) ? "try" : request.Currency.Trim().ToLowerInvariant();
        var paymentMethod = MapCardToStripeTestPaymentMethod(normalizedCardDigits);

        using var message = new HttpRequestMessage(HttpMethod.Post, "v1/payment_intents");
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);
        if (!string.IsNullOrWhiteSpace(request.IdempotencyKey))
        {
            message.Headers.TryAddWithoutValidation("Idempotency-Key", $"create-{request.IdempotencyKey.Trim()}");
        }

        message.Content = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["amount"] = minorAmount.ToString(CultureInfo.InvariantCulture),
            ["currency"] = currency,
            ["payment_method"] = paymentMethod,
            ["automatic_payment_methods[enabled]"] = "true",
            ["automatic_payment_methods[allow_redirects]"] = "never",
            ["metadata[reservation_id]"] = request.ReservationId.ToString(),
            ["metadata[user_id]"] = request.UserId.ToString()
        });

        try
        {
            using var response = await _httpClient.SendAsync(message, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);

            if (!response.IsSuccessStatusCode)
            {
                var errorMessage = ExtractStripeError(body) ?? "Stripe Test PaymentIntent oluşturulamadı.";
                return new PaymentProviderResult(false, string.Empty, errorMessage);
            }

            using var doc = JsonDocument.Parse(body);
            var intentId = doc.RootElement.TryGetProperty("id", out var idProp) ? idProp.GetString() : null;
            if (string.IsNullOrWhiteSpace(intentId))
                return new PaymentProviderResult(false, string.Empty, "Stripe Test API geçerli bir PaymentIntent kimliği döndürmedi.");

            return new PaymentProviderResult(true, intentId);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Stripe Test API PaymentIntent oluşturma hatası -> ReservationId: {ReservationId}", request.ReservationId);
            return new PaymentProviderResult(false, string.Empty, "Stripe Test API ile iletişim kurulamadı.");
        }
    }

    private async Task<PaymentProviderResult> VerifyAndConfirmStripePaymentIntentAsync(
        string paymentIntentId,
        string secretKey,
        CancellationToken cancellationToken)
    {
        try
        {
            using var getMsg = new HttpRequestMessage(HttpMethod.Get, $"v1/payment_intents/{Uri.EscapeDataString(paymentIntentId)}");
            getMsg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

            using var getResp = await _httpClient.SendAsync(getMsg, cancellationToken);
            var getBody = await getResp.Content.ReadAsStringAsync(cancellationToken);

            if (!getResp.IsSuccessStatusCode)
            {
                var err = ExtractStripeError(getBody) ?? "Stripe Test PaymentIntent sorgulanamadı.";
                return new PaymentProviderResult(false, paymentIntentId, err);
            }

            using var getDoc = JsonDocument.Parse(getBody);
            var status = getDoc.RootElement.TryGetProperty("status", out var statusProp) ? statusProp.GetString() : null;

            if (string.Equals(status, "succeeded", StringComparison.OrdinalIgnoreCase))
                return new PaymentProviderResult(true, paymentIntentId);

            if (string.Equals(status, "requires_confirmation", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(status, "requires_capture", StringComparison.OrdinalIgnoreCase))
            {
                using var confirmMsg = new HttpRequestMessage(HttpMethod.Post, $"v1/payment_intents/{Uri.EscapeDataString(paymentIntentId)}/confirm");
                confirmMsg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", secretKey);

                using var confirmResp = await _httpClient.SendAsync(confirmMsg, cancellationToken);
                var confirmBody = await confirmResp.Content.ReadAsStringAsync(cancellationToken);

                if (!confirmResp.IsSuccessStatusCode)
                {
                    var err = ExtractStripeError(confirmBody) ?? "Test kartı ödemesi Stripe tarafından reddedildi.";
                    return new PaymentProviderResult(false, paymentIntentId, err);
                }

                using var confirmDoc = JsonDocument.Parse(confirmBody);
                var confirmedStatus = confirmDoc.RootElement.TryGetProperty("status", out var csProp) ? csProp.GetString() : null;
                if (string.Equals(confirmedStatus, "succeeded", StringComparison.OrdinalIgnoreCase))
                    return new PaymentProviderResult(true, paymentIntentId);

                return new PaymentProviderResult(false, paymentIntentId, $"Stripe ödeme durumu tamamlanmadı ({confirmedStatus}).");
            }

            return new PaymentProviderResult(false, paymentIntentId, $"Stripe ödeme durumu onaylanmadı ({status}).");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Stripe Test API doğrulama hatası -> PaymentIntentId: {PaymentIntentId}", paymentIntentId);
            return new PaymentProviderResult(false, paymentIntentId, "Stripe Test API doğrulaması sırasında bağlantı hatası oluştu.");
        }
    }

    private static string BuildSandboxReference(string? normalizedDigits)
    {
        var suffix = Guid.NewGuid().ToString("N")[..14];
        return normalizedDigits switch
        {
            "4000000000000002" => $"{SandboxDeclinedPrefix}{suffix}",
            "4000000000009995" => $"{SandboxInsufficientPrefix}{suffix}",
            "4000000000000127" => $"{SandboxExpiredPrefix}{suffix}",
            _ => $"{SandboxPrefix}{suffix}"
        };
    }

    private static PaymentProviderResult VerifySandboxPayment(string providerReference)
    {
        if (providerReference.StartsWith(SandboxDeclinedPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return new PaymentProviderResult(
                false,
                providerReference,
                "Test kartı banka tarafından reddedildi (Sandbox: card_declined).");
        }

        if (providerReference.StartsWith(SandboxInsufficientPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return new PaymentProviderResult(
                false,
                providerReference,
                "Test kartında bakiye yetersiz (Sandbox: insufficient_funds).");
        }

        if (providerReference.StartsWith(SandboxExpiredPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return new PaymentProviderResult(
                false,
                providerReference,
                "Test kartı süresi dolmuş olarak reddedildi (Sandbox: expired_card).");
        }

        return new PaymentProviderResult(true, providerReference);
    }

    private static string MapCardToStripeTestPaymentMethod(string? normalizedDigits) =>
        normalizedDigits switch
        {
            "4000000000000002" => "pm_card_chargeDeclined",
            "4000000000009995" => "pm_card_chargeDeclinedInsufficientFunds",
            "4000000000000127" => "pm_card_chargeDeclinedExpiredCard",
            "5555555555554444" => "pm_card_mastercard",
            _ => "pm_card_visa"
        };

    private static string? ExtractStripeError(string jsonBody)
    {
        if (string.IsNullOrWhiteSpace(jsonBody))
            return null;

        try
        {
            using var doc = JsonDocument.Parse(jsonBody);
            if (doc.RootElement.TryGetProperty("error", out var errorElem) &&
                errorElem.TryGetProperty("message", out var msgElem))
            {
                return msgElem.GetString();
            }
        }
        catch
        {
            // JSON formatında olmayan yanıtları yoksay
        }

        return null;
    }

    public static string? ValidateCard(PaymentCardDetails card, out string? normalizedDigits)
    {
        normalizedDigits = null;

        if (string.IsNullOrWhiteSpace(card.CardHolderName) || card.CardHolderName.Trim().Length < 2)
            return "Kart üzerindeki isim en az 2 karakter olmalıdır.";

        if (string.IsNullOrWhiteSpace(card.CardNumber))
            return "Kart numarası zorunludur.";

        var digitsBuilder = new char[card.CardNumber.Length];
        var count = 0;
        foreach (var ch in card.CardNumber)
        {
            if (ch is ' ' or '-')
                continue;

            if (!char.IsAsciiDigit(ch))
                return "Kart numarası yalnızca rakamlardan oluşmalıdır.";

            digitsBuilder[count++] = ch;
        }

        if (count is < 13 or > 19)
            return "Kart numarası 13 ile 19 hane arasında olmalıdır.";

        var digits = new string(digitsBuilder, 0, count);
        if (!PassesLuhn(digits))
            return "Geçersiz kart numarası (Luhn doğrulaması başarısız).";

        if (!TryValidateExpiry(card.Expiry, out var expiryError))
            return expiryError;

        if (string.IsNullOrWhiteSpace(card.Cvc))
            return "CVC güvenlik kodu zorunludur.";

        var cvc = card.Cvc.Trim();
        if (cvc.Length is < 3 or > 4 || !cvc.All(char.IsAsciiDigit))
            return "Geçersiz CVC güvenlik kodu (3 veya 4 haneli rakam olmalıdır).";

        normalizedDigits = digits;
        return null;
    }

    public static bool PassesLuhn(string digits)
    {
        var sum = 0;
        var alternate = false;

        for (var i = digits.Length - 1; i >= 0; i--)
        {
            var n = digits[i] - '0';
            if (alternate)
            {
                n *= 2;
                if (n > 9)
                    n -= 9;
            }

            sum += n;
            alternate = !alternate;
        }

        return sum > 0 && sum % 10 == 0;
    }

    private static bool TryValidateExpiry(string? expiry, out string? errorMessage)
    {
        errorMessage = null;
        if (string.IsNullOrWhiteSpace(expiry))
        {
            errorMessage = "Son kullanma tarihi (AA/YY) zorunludur.";
            return false;
        }

        var parts = expiry.Trim().Split('/');
        if (parts.Length != 2 ||
            !int.TryParse(parts[0].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var month) ||
            !int.TryParse(parts[1].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var rawYear))
        {
            errorMessage = "Son kullanma tarihi AA/YY formatında olmalıdır.";
            return false;
        }

        if (month is < 1 or > 12)
        {
            errorMessage = "Son kullanma ayı 01 ile 12 arasında olmalıdır.";
            return false;
        }

        var year = parts[1].Trim().Length == 2 ? 2000 + rawYear : rawYear;
        var now = DateTime.UtcNow;
        if (year < now.Year || (year == now.Year && month < now.Month) || year > now.Year + 25)
        {
            errorMessage = "Kartın son kullanma tarihi geçmiş veya geçersiz.";
            return false;
        }

        return true;
    }
}
