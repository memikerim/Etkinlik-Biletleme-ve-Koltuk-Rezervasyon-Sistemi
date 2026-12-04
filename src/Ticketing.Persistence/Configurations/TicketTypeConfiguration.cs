using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Ticketing.Domain.Entities;

namespace Ticketing.Persistence.Configurations;

public class TicketTypeConfiguration : IEntityTypeConfiguration<TicketType>
{
    public void Configure(EntityTypeBuilder<TicketType> builder)
    {
        builder.ToTable("TicketTypes");

        builder.HasKey(tt => tt.Id);

        builder.Property(tt => tt.Name)
            .IsRequired()
            .HasMaxLength(150);

        builder.Property(tt => tt.SeatCategory)
            .HasConversion<string>()
            .HasMaxLength(30);

        builder.Property(tt => tt.Price)
            .HasPrecision(18, 2);

        builder.HasIndex(tt => new { tt.SessionId, tt.Name })
            .IsUnique();

        builder.HasOne(tt => tt.Session)
            .WithMany(s => s.TicketTypes)
            .HasForeignKey(tt => tt.SessionId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany<ReservationItem>()
            .WithOne(ri => ri.TicketType)
            .HasForeignKey(ri => ri.TicketTypeId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
