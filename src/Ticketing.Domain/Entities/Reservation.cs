using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class Reservation : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid SessionId { get; set; }
    public ReservationStatus Status { get; set; } = ReservationStatus.Pending;
    public DateTime ExpiresAt { get; set; }
    public string? IdempotencyKey { get; set; }
    public int ExtensionCount { get; set; } = 0;

    public User User { get; set; } = null!;
    public EventSession Session { get; set; } = null!;
    public Payment? Payment { get; set; }
    public ICollection<ReservationItem> Items { get; set; } = new List<ReservationItem>();
}
