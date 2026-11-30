using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Enums;

namespace Ticketing.Infrastructure.BackgroundServices;

public class ReservationExpirationWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ReservationExpirationWorker> _logger;
    private static readonly TimeSpan CheckInterval = TimeSpan.FromSeconds(30);

    public ReservationExpirationWorker(
        IServiceScopeFactory scopeFactory,
        ILogger<ReservationExpirationWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("ReservationExpirationWorker başlatıldı. Kontrol aralığı: {Seconds} saniye.", CheckInterval.TotalSeconds);

        await ExpirePendingReservationsAsync(stoppingToken);

        using var timer = new PeriodicTimer(CheckInterval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            await ExpirePendingReservationsAsync(stoppingToken);
        }
    }

    private async Task ExpirePendingReservationsAsync(CancellationToken cancellationToken)
    {
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<IAppDbContext>();

            var now = DateTime.UtcNow;
            var expiredReservations = await context.Reservations
                .Where(r => r.Status == ReservationStatus.Pending && r.ExpiresAt <= now)
                .ToListAsync(cancellationToken);

            if (expiredReservations.Count == 0)
                return;

            foreach (var reservation in expiredReservations)
            {
                reservation.Status = ReservationStatus.Expired;
            }

            await context.SaveChangesAsync(cancellationToken);

            _logger.LogInformation(
                "{Count} adet süresi dolmuş Pending rezervasyon Expired olarak güncellendi.",
                expiredReservations.Count);
        }
        catch (OperationCanceledException)
        {
            // Uygulama kapanırken iptal edilmesi normaldir.
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Süresi dolan rezervasyonlar temizlenirken hata oluştu.");
        }
    }
}
