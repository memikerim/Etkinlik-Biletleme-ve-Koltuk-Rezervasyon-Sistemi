using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class Ticket : BaseEntity
{
    public Guid SessionId { get; set; }
    public Guid SeatId { get; set; }
    public Guid UserId { get; set; }
    public Guid PaymentId { get; set; }
    public Guid? TicketTypeId { get; set; }
    public string TicketCode { get; set; } = string.Empty;
    public string? QrCode { get; set; }
    public decimal FinalPrice { get; set; }
    public TicketStatus Status { get; set; } = TicketStatus.Active;
    public DateTime IssuedAt { get; set; } = DateTime.UtcNow;

    public EventSession Session { get; set; } = null!;
    public Seat Seat { get; set; } = null!;
    public User User { get; set; } = null!;
    public Payment Payment { get; set; } = null!;
    public TicketType? TicketType { get; set; }
}
