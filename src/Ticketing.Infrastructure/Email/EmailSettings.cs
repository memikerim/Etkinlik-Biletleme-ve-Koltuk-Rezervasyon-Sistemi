namespace Ticketing.Infrastructure.Email;

public sealed class EmailSettings
{
    public const string SectionName = "EmailSettings";

    public string SmtpHost { get; set; } = "localhost";
    public int SmtpPort { get; set; } = 1025;
    public string FromEmail { get; set; } = "noreply@ticketing.com";
    public string FromName { get; set; } = "Biletleme Sistemi";
    public string? Username { get; set; }
    public string? Password { get; set; }
    public bool EnableSsl { get; set; } = false;
}
