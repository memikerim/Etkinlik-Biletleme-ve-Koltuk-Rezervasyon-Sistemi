namespace Ticketing.Application.Features.Outbox.Dtos;

public record OutboxMessageDto(
    Guid Id,
    string Type,
    string Payload,
    string? CorrelationId,
    DateTime CreatedAt,
    DateTime? ProcessedAt,
    int RetryCount,
    string? ErrorMessage);

public record ProcessOutboxResponse(int ProcessedCount);
