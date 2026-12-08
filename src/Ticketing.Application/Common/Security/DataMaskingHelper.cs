using System.Text.RegularExpressions;

namespace Ticketing.Application.Common.Security;

public static class DataMaskingHelper
{
    public static string MaskEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return string.Empty;

        var parts = email.Split('@');
        if (parts.Length != 2) return "***";

        var name = parts[0];
        var domain = parts[1];

        var maskedName = name.Length switch
        {
            <= 2 => name[0] + "*",
            _ => name[..2] + new string('*', Math.Max(1, name.Length - 3)) + name[^1]
        };

        return $"{maskedName}@{domain}";
    }

    public static string MaskCardNumber(string? cardNumber)
    {
        if (string.IsNullOrWhiteSpace(cardNumber)) return string.Empty;
        var digitsOnly = Regex.Replace(cardNumber, @"\D", "");
        if (digitsOnly.Length < 10) return "****";

        return $"{digitsOnly[..4]} **** **** {digitsOnly[^4..]}";
    }
}
