namespace Ticketing.Application.Abstractions;

public interface IOutboxProcessor
{
    Task<int> ProcessPendingMessagesAsync(CancellationToken cancellationToken = default);
}

public interface IReservationExpirationJob
{
    Task ExpirePendingReservationsAsync(CancellationToken cancellationToken = default);
}

public interface IUpcomingEventReminderJob
{
    Task SendUpcomingRemindersAsync(CancellationToken cancellationToken = default);
}

public interface IDailySalesSummaryJob
{
    Task GenerateDailySummaryAsync(CancellationToken cancellationToken = default);
}
