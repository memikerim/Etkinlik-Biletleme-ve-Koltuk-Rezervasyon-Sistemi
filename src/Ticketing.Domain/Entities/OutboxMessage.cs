using System.Text.Json;
using Ticketing.Domain.Common;

namespace Ticketing.Domain.Entities;

public class OutboxMessage : BaseEntity
{
    public string Type { get; set; } = string.Empty;
    public string Payload { get; set; } = string.Empty;
    public string? CorrelationId { get; set; }
    public DateTime? ProcessedAt { get; set; }
    public int RetryCount { get; set; } = 0;
    public string? ErrorMessage { get; set; }

    public static OutboxMessage Create(string type, object payload, string? correlationId = null) => new()
    {
        Type = type,
        Payload = JsonSerializer.Serialize(payload),
        CorrelationId = correlationId
    };
}
