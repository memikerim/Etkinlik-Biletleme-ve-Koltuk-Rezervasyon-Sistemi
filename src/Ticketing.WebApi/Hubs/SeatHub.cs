using Microsoft.AspNetCore.SignalR;

namespace Ticketing.WebApi.Hubs;

public sealed class SeatHub : Hub
{
    private readonly ILogger<SeatHub> _logger;

    public SeatHub(ILogger<SeatHub> logger)
    {
        _logger = logger;
    }

    public static string GetSessionGroupName(Guid sessionId) => $"session:{sessionId}";

    public Task JoinSessionGroup(Guid sessionId) =>
        Groups.AddToGroupAsync(Context.ConnectionId, GetSessionGroupName(sessionId));

    public Task LeaveSessionGroup(Guid sessionId) =>
        Groups.RemoveFromGroupAsync(Context.ConnectionId, GetSessionGroupName(sessionId));

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        if (exception is not null)
        {
            _logger.LogWarning(
                exception,
                "SignalR bağlantısı hata ile sonlandı -> ConnectionId: {ConnectionId}",
                Context.ConnectionId);
        }

        return base.OnDisconnectedAsync(exception);
    }
}
