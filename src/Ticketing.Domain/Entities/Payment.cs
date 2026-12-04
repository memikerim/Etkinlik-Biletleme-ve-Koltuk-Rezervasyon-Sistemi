using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Domain.Entities;

public class Payment : BaseEntity
{
    public Guid ReservationId { get; set; }
    public Guid UserId { get; set; }
    public decimal Amount { get; set; }
    public string Currency { get; set; } = "TRY";
    public string ProviderName { get; set; } = "Mock";
    public string ProviderReference { get; set; } = string.Empty;
    public string? IdempotencyKey { get; set; }
    public PaymentStatus Status { get; set; } = PaymentStatus.Pending;
    public DateTime? PaidAt { get; set; }
    public DateTime? RefundedAt { get; set; }
    public string? FailureReason { get; set; }

    public Reservation Reservation { get; set; } = null!;
    public User User { get; set; } = null!;
    public ICollection<Ticket> Tickets { get; set; } = new List<Ticket>();
}
