using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class Seat : BaseEntity
{
    public Guid HallId { get; set; }
    public string RowNumber { get; set; } = string.Empty;
    public int SeatNumber { get; set; }
    public SeatCategory Category { get; set; } = SeatCategory.Standard;
    public bool IsActive { get; set; } = true;

    public Hall Hall { get; set; } = null!;
}
