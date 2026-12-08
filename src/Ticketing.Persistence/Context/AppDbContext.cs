using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;

namespace Ticketing.Persistence.Context;

public class AppDbContext : DbContext, IAppDbContext
{
    private readonly ICorrelationIdAccessor? _correlationIdAccessor;

    public AppDbContext(
        DbContextOptions<AppDbContext> options,
        ICorrelationIdAccessor? correlationIdAccessor = null) : base(options)
    {
        _correlationIdAccessor = correlationIdAccessor;
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Venue> Venues => Set<Venue>();
    public DbSet<Hall> Halls => Set<Hall>();
    public DbSet<Seat> Seats => Set<Seat>();
    public DbSet<Event> Events => Set<Event>();
    public DbSet<EventSession> EventSessions => Set<EventSession>();
    public DbSet<TicketType> TicketTypes => Set<TicketType>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<ReservationItem> ReservationItems => Set<ReservationItem>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<Ticket> Tickets => Set<Ticket>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<Notification> Notifications => Set<Notification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var currentCorrelationId = _correlationIdAccessor?.CorrelationId;

        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = DateTime.UtcNow;
            }
        }

        if (!string.IsNullOrWhiteSpace(currentCorrelationId))
        {
            foreach (var entry in ChangeTracker.Entries<OutboxMessage>())
            {
                if (entry.State == EntityState.Added && string.IsNullOrWhiteSpace(entry.Entity.CorrelationId))
                {
                    entry.Entity.CorrelationId = currentCorrelationId;
                }
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}
