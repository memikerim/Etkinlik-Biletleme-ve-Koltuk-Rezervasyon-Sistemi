namespace Ticketing.Application.Abstractions;

public interface ICorrelationIdAccessor
{
    string? CorrelationId { get; }
    void Set(string correlationId);
}
