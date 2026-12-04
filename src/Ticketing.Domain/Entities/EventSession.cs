using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class EventSession : BaseEntity
{
    public Guid EventId { get; set; }
    public Guid HallId { get; set; }
    public DateTime StartTime { get; set; }
    public DateTime EndTime { get; set; }
    public decimal BasePrice { get; set; }
    public SessionStatus Status { get; set; } = SessionStatus.Draft;
    public uint Version { get; set; }

    public Event Event { get; set; } = null!;
    public Hall Hall { get; set; } = null!;
    public ICollection<TicketType> TicketTypes { get; set; } = new List<TicketType>();
    public ICollection<Reservation> Reservations { get; set; } = new List<Reservation>();
    public ICollection<Ticket> Tickets { get; set; } = new List<Ticket>();
}
