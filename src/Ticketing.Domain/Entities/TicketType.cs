using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class TicketType : BaseEntity
{
    public Guid SessionId { get; set; }
    public string Name { get; set; } = string.Empty;
    public SeatCategory SeatCategory { get; set; } = SeatCategory.Standard;
    public decimal Price { get; set; }
    public int Quota { get; set; }
    public DateTime SaleStart { get; set; }
    public DateTime SaleEnd { get; set; }
    public bool IsActive { get; set; } = true;

    public EventSession Session { get; set; } = null!;
}
