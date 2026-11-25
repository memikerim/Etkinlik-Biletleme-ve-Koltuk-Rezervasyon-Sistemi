using Ticketing.Domain.Common;

namespace Ticketing.Domain.Entities;

public class Event : BaseEntity
{
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }

    public ICollection<EventSession> EventSessions { get; set; } = new List<EventSession>();
}
