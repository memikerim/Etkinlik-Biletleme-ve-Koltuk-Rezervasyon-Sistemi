using Microsoft.AspNetCore.SignalR;

namespace Ticketing.WebApi.Hubs;

public sealed class SeatHub : Hub
{
    public static string GetSessionGroupName(Guid sessionId) => $"session:{sessionId}";

    public Task JoinSessionGroup(Guid sessionId) =>
        Groups.AddToGroupAsync(Context.ConnectionId, GetSessionGroupName(sessionId));

    public Task LeaveSessionGroup(Guid sessionId) =>
        Groups.RemoveFromGroupAsync(Context.ConnectionId, GetSessionGroupName(sessionId));
}
