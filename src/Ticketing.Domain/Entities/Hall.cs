using Ticketing.Domain.Common;

namespace Ticketing.Domain.Entities;

public class Hall : BaseEntity
{
    public Guid VenueId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int TotalCapacity { get; set; }

    public Venue Venue { get; set; } = null!;
    public ICollection<Seat> Seats { get; set; } = new List<Seat>();
    public ICollection<EventSession> EventSessions { get; set; } = new List<EventSession>();
}
