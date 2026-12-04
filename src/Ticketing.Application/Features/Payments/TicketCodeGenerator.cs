using System.Security.Cryptography;
using System.Text;

namespace Ticketing.Application.Features.Payments;

public static class TicketCodeGenerator
{
    public static string GenerateTicketCode() =>
        $"TKT-{Guid.NewGuid().ToString("N")[..10].ToUpperInvariant()}";

    public static string GenerateQrCode(Guid sessionId, Guid seatId, string ticketCode)
    {
        var raw = $"{sessionId:N}:{seatId:N}:{ticketCode}:{Guid.NewGuid():N}";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return $"QR-{Convert.ToHexString(hash)[..32]}";
    }
}
