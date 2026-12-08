using Ticketing.Application.Abstractions;

namespace Ticketing.Infrastructure.Observability;

public sealed class CorrelationIdAccessor : ICorrelationIdAccessor
{
    private static readonly AsyncLocal<string?> Current = new();

    public string? CorrelationId => Current.Value;

    public void Set(string correlationId)
    {
        Current.Value = correlationId;
    }
}
