using Ticketing.Domain.Common;

namespace Ticketing.Domain.Entities;

public class Favorite : BaseEntity
{
    public Guid EventId { get; set; }
    public Guid UserId { get; set; }

    public Event Event { get; set; } = null!;
    public User User { get; set; } = null!;
}
