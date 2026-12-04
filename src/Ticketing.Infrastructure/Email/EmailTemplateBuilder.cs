using System.Net;

namespace Ticketing.Infrastructure.Email;

public static class EmailTemplateBuilder
{
    private static string Wrap(string heading, string bodyHtml) => $"""
        <!DOCTYPE html>
        <html lang="tr">
        <body style="font-family: Arial, sans-serif; color: #222; line-height: 1.5;">
          <div style="max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 24px;">
            <h2 style="margin-top: 0; color: #1d4ed8;">{WebUtility.HtmlEncode(heading)}</h2>
            {bodyHtml}
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
            <p style="font-size: 12px; color: #6b7280;">Biletleme Sistemi otomatik bilgilendirme e-postasıdır.</p>
          </div>
        </body>
        </html>
        """;

    public static (string Subject, string Html) Welcome(string fullName) =>
        ("Biletleme Sistemine Hoş Geldiniz",
         Wrap("Hoş Geldiniz!", $"<p>Merhaba <strong>{WebUtility.HtmlEncode(fullName)}</strong>, hesabınız başarıyla oluşturuldu.</p>"));

    public static (string Subject, string Html) PasswordReset(string resetCode) =>
        ("Şifre Sıfırlama Talebi",
         Wrap("Şifre Sıfırlama", $"<p>Şifrenizi yenilemek için tek kullanımlık kodunuz: <strong>{WebUtility.HtmlEncode(resetCode)}</strong></p>"));

    public static (string Subject, string Html) ReservationCreated(string eventTitle, int seatCount, DateTime expiresAtUtc) =>
        ($"Rezervasyonunuz Oluşturuldu - {eventTitle}",
         Wrap("Rezervasyon Oluşturuldu",
              $"<p><strong>{WebUtility.HtmlEncode(eventTitle)}</strong> etkinliği için <strong>{seatCount}</strong> koltuk rezerve edildi.</p>" +
              $"<p>Ödemenizi <strong>{expiresAtUtc:dd.MM.yyyy HH:mm} UTC</strong> tarihine kadar tamamlayabilirsiniz.</p>"));

    public static (string Subject, string Html) ReservationExpired(Guid reservationId) =>
        ("Rezervasyon Süreniz Doldu",
         Wrap("Rezervasyon Süresi Doldu",
              $"<p><code>{reservationId}</code> numaralı rezervasyonunuzun ödeme süresi dolduğu için iptal edildi ve koltuklar serbest bırakıldı.</p>"));

    public static (string Subject, string Html) PaymentSucceeded(decimal amount, string currency, int ticketCount) =>
        ("Ödemeniz Onaylandı ve Biletleriniz Hazır",
         Wrap("Ödeme Başarılı & Bilet Bilgileri",
              $"<p><strong>{amount:F2} {WebUtility.HtmlEncode(currency)}</strong> tutarındaki ödemeniz onaylandı.</p>" +
              $"<p><strong>{ticketCount}</strong> adet QR kodlu biletiniz hesabınıza tanımlandı.</p>"));

    public static (string Subject, string Html) PaymentFailed(string reason) =>
        ("Ödeme İşlemi Başarısız Oldu",
         Wrap("Ödeme Başarısız",
              $"<p>Ödeme işleminiz tamamlanamadı. Sebep: <strong>{WebUtility.HtmlEncode(reason)}</strong></p><p>Seçtiğiniz koltuklar serbest bırakıldı.</p>"));

    public static (string Subject, string Html) PaymentRefunded(decimal amount, string currency) =>
        ("Ödeme İadeniz Tamamlandı",
         Wrap("İade Tamamlandı",
              $"<p><strong>{amount:F2} {WebUtility.HtmlEncode(currency)}</strong> tutarındaki iade işleminiz başarıyla tamamlandı ve ilgili biletler iptal edildi.</p>"));

    public static (string Subject, string Html) UpcomingEventReminder(string eventTitle, DateTime startTimeUtc) =>
        ($"Etkinlik Hatırlatması - {eventTitle}",
         Wrap("Etkinliğiniz Yaklaşıyor",
              $"<p><strong>{WebUtility.HtmlEncode(eventTitle)}</strong> etkinliği <strong>{startTimeUtc:dd.MM.yyyy HH:mm} UTC</strong> tarihinde başlayacaktır.</p>"));

    public static (string Subject, string Html) EventCancelled(string eventTitle) =>
        ($"Etkinlik İptal Bildirimi - {eventTitle}",
         Wrap("Etkinlik İptal Edildi",
              $"<p>Üzgünüz, <strong>{WebUtility.HtmlEncode(eventTitle)}</strong> etkinliği iptal edilmiştir. Bilet ve iade süreçleri hesabınız üzerinden takip edilebilir.</p>"));

    public static (string Subject, string Html) ReportExportReady(string reportType, string fileName) =>
        ($"Raporunuz Hazır - {reportType}",
         Wrap("Rapor Dışa Aktarımı Tamamlandı",
              $"<p>Talep ettiğiniz <strong>{WebUtility.HtmlEncode(reportType)}</strong> raporu oluşturuldu (Dosya: <code>{WebUtility.HtmlEncode(fileName)}</code>).</p>"));
}
