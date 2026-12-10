using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Email;

public sealed class SmtpEmailService : IEmailService
{
    private readonly EmailSettings _settings;
    private readonly ILogger<SmtpEmailService> _logger;

    public SmtpEmailService(
        IOptions<EmailSettings> options,
        ILogger<SmtpEmailService> logger)
    {
        _settings = options.Value;
        _logger = logger;
    }

    public async Task SendAsync(
        string toEmail,
        string subject,
        string htmlBody,
        CancellationToken cancellationToken = default)
    {
        var isUnconfiguredLocal = string.IsNullOrWhiteSpace(_settings.SmtpHost) ||
            ((_settings.SmtpHost.Equals("localhost", StringComparison.OrdinalIgnoreCase) || _settings.SmtpHost == "127.0.0.1") &&
             string.IsNullOrWhiteSpace(_settings.Username));

        if (isUnconfiguredLocal)
        {
            _logger.LogInformation("SMTP yapılandırılmadığı için e-posta gönderimi simüle edildi -> Alıcı: {To}, Konu: {Subject}", toEmail, subject);
            return;
        }

        using var message = new MailMessage
        {
            From = new MailAddress(_settings.FromEmail, _settings.FromName),
            Subject = subject,
            Body = htmlBody,
            IsBodyHtml = true
        };
        message.To.Add(toEmail);

        using var client = new SmtpClient(_settings.SmtpHost, _settings.SmtpPort)
        {
            EnableSsl = _settings.EnableSsl
        };

        if (!string.IsNullOrWhiteSpace(_settings.Username))
        {
            client.Credentials = new NetworkCredential(_settings.Username, _settings.Password);
        }

        await client.SendMailAsync(message, cancellationToken);
        _logger.LogInformation("E-posta gönderildi -> Alıcı: {To}, Konu: {Subject}", toEmail, subject);
    }
}
