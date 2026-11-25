using Ticketing.Domain.Common;

namespace Ticketing.Domain.Entities;

public class ReservationItem : BaseEntity
{
    public Guid ReservationId { get; set; }
    public Guid SeatId { get; set; }
    public decimal Price { get; set; }

    public Reservation Reservation { get; set; } = null!;
    public Seat Seat { get; set; } = null!;
}
