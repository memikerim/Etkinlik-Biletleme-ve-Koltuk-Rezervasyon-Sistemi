namespace Ticketing.Application.Features.Notifications.Dtos;

public record NotificationDto(
    Guid Id,
    string Type,
    string Title,
    string Message,
    bool IsRead,
    DateTime CreatedAt,
    DateTime? ReadAt);

public record UnreadNotificationCountDto(int UnreadCount);
public record MarkAllReadResponse(int UpdatedCount);
