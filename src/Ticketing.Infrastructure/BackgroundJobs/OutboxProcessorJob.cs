using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.BackgroundJobs;

public sealed class OutboxProcessorJob : IOutboxProcessor
{
    private const int MaxRetryCount = 5;
    private const int BatchSize = 20;

    private readonly IAppDbContext _context;
    private readonly ILogger<OutboxProcessorJob> _logger;

    public OutboxProcessorJob(IAppDbContext context, ILogger<OutboxProcessorJob> logger)
    {
        _context = context;
        _logger = logger;
    }

    [DisableConcurrentExecution(timeoutInSeconds: 60)]
    public async Task<int> ProcessPendingMessagesAsync(CancellationToken cancellationToken = default)
    {
        var messages = await _context.OutboxMessages
            .Where(m => m.ProcessedAt == null && m.RetryCount < MaxRetryCount)
            .OrderBy(m => m.CreatedAt)
            .Take(BatchSize)
            .ToListAsync(cancellationToken);

        if (messages.Count == 0)
            return 0;

        var processedCount = 0;

        foreach (var message in messages)
        {
            try
            {
                if (message.Type.Equals("SimulateFailure", StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException("Simüle edilmiş outbox işleme hatası.");

                _logger.LogInformation(
                    "Outbox mesajı işlendi -> Id: {Id}, Type: {Type}, Payload: {Payload}",
                    message.Id, message.Type, message.Payload);

                message.ProcessedAt = DateTime.UtcNow;
                message.ErrorMessage = null;
                processedCount++;
            }
            catch (Exception ex)
            {
                message.RetryCount++;
                message.ErrorMessage = ex.Message.Length > 2000 ? ex.Message[..2000] : ex.Message;

                _logger.LogWarning(
                    ex,
                    "Outbox mesajı işlenemedi -> Id: {Id}, Type: {Type}, Retry: {Retry}/{Max}",
                    message.Id, message.Type, message.RetryCount, MaxRetryCount);
            }
        }

        await _context.SaveChangesAsync(cancellationToken);
        return processedCount;
    }
}
