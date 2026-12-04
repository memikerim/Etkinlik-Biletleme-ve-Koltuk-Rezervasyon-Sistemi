using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class Event : BaseEntity
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }
    public int MinimumAge { get; set; } = 0;
    public string? PosterUrl { get; set; }
    public EventStatus Status { get; set; } = EventStatus.Draft;
    public Guid? OrganizerId { get; set; }

    public User? Organizer { get; set; }
    public ICollection<EventSession> EventSessions { get; set; } = new List<EventSession>();
}
