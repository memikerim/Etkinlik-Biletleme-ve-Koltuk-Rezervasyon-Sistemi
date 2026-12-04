using Ticketing.Domain.Common;

namespace Ticketing.Domain.Entities;

public class Review : BaseEntity
{
    public Guid EventId { get; set; }
    public Guid UserId { get; set; }
    public int Rating { get; set; }
    public string Comment { get; set; } = string.Empty;

    public Event Event { get; set; } = null!;
    public User User { get; set; } = null!;
}
