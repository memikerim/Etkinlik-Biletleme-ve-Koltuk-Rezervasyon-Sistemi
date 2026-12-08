using System.Text.RegularExpressions;

namespace Ticketing.Application.Common.Security;

public static class FileSecurityValidator
{
    private const long MaxFileSizeBytes = 5 * 1024 * 1024; // 5 MB

    private static readonly Dictionary<string, (string MimeType, byte[][] Signatures)> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        { ".jpg", ("image/jpeg", [ [0xFF, 0xD8, 0xFF] ]) },
        { ".jpeg", ("image/jpeg", [ [0xFF, 0xD8, 0xFF] ]) },
        { ".png", ("image/png", [ [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] ]) },
        { ".webp", ("image/webp", [ [0x52, 0x49, 0x46, 0x46] ]) } // RIFF
    };

    public static (bool IsValid, string? ErrorMessage) ValidateImage(
        string fileName,
        string contentType,
        long length,
        byte[] fileBytes)
    {
        if (length <= 0)
            return (false, "Dosya boş olamaz.");

        if (length > MaxFileSizeBytes)
            return (false, "Dosya boyutu 5 MB sınırını aşamaz.");

        var ext = Path.GetExtension(fileName);
        if (string.IsNullOrWhiteSpace(ext) || !AllowedExtensions.TryGetValue(ext, out var config))
            return (false, "Desteklenmeyen dosya uzantısı. Yalnızca .jpg, .jpeg, .png ve .webp kabul edilir.");

        if (!string.Equals(contentType, config.MimeType, StringComparison.OrdinalIgnoreCase))
            return (false, $"Geçersiz MIME tipi ({contentType}). Beklenen: {config.MimeType}");

        // Magic Bytes (İmza) Kontrolü
        var matchesSignature = config.Signatures.Any(sig =>
            fileBytes.Length >= sig.Length &&
            sig.SequenceEqual(fileBytes.Take(sig.Length)));

        if (!matchesSignature)
            return (false, "Dosya içeriği belirtilen resim formatı ile uyuşmuyor (sahte uzantı şüphesi).");

        return (true, null);
    }

    public static string GenerateSafeFileName(string originalFileName)
    {
        var ext = Path.GetExtension(originalFileName).ToLowerInvariant();
        var safeBase = Regex.Replace(Path.GetFileNameWithoutExtension(originalFileName), @"[^a-zA-Z0-9_\-]", "");
        if (string.IsNullOrWhiteSpace(safeBase))
            safeBase = "upload";

        return $"{safeBase}_{Guid.NewGuid():N}{ext}";
    }
}
