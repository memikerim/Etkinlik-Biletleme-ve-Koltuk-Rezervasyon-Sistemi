using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;
using Ticketing.Persistence.Context;

namespace Ticketing.Persistence.Seed;

public static class DbSeeder
{
    public static async Task SeedAsync(IServiceProvider serviceProvider)
    {
        using var scope = serviceProvider.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var passwordHasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

        if (context.Database.IsRelational())
        {
            await context.Database.MigrateAsync();
        }

        if (await context.Users.AnyAsync())
        {
            var draftSeedEvents = await context.Events
                .Where(e => e.Title == "Senfoni Orkestrası Özel Konseri" && e.Status == EventStatus.Draft)
                .ToListAsync();
            if (draftSeedEvents.Count > 0)
            {
                foreach (var draftEvent in draftSeedEvents)
                    draftEvent.Status = EventStatus.Published;
                await context.SaveChangesAsync();
            }
            return;
        }

        // 1. Kullanıcılar (Admin & Müşteri)
        var admin = new User
        {
            Email = "admin@ticketing.com",
            PasswordHash = passwordHasher.Hash("Admin123!"),
            FirstName = "Sistem",
            LastName = "Yöneticisi",
            Role = UserRole.Admin
        };

        var customer = new User
        {
            Email = "user@ticketing.com",
            PasswordHash = passwordHasher.Hash("User123!"),
            FirstName = "Ahmet",
            LastName = "Yılmaz",
            Role = UserRole.Customer
        };

        context.Users.AddRange(admin, customer);

        // 2. Mekan ve Salon
        var venue = new Venue
        {
            Name = "Zorlu PSM",
            City = "İstanbul",
            Address = "Levazım Mah. Koru Sok. No:2 Beşiktaş"
        };

        var hall = new Hall
        {
            Venue = venue,
            Name = "Turkcell Sahnesi",
            TotalCapacity = 30
        };

        context.Venues.Add(venue);
        context.Halls.Add(hall);

        // 3. Koltuk Düzeni (A: VIP, B: Standart, C: Balkon — her sırada 10 koltuk)
        var rows = new (string Row, SeatCategory Category)[]
        {
            ("A", SeatCategory.Vip),
            ("B", SeatCategory.Standard),
            ("C", SeatCategory.Balcony)
        };

        var seats = new List<Seat>();
        foreach (var (row, category) in rows)
        {
            for (int num = 1; num <= 10; num++)
            {
                seats.Add(new Seat
                {
                    Hall = hall,
                    RowNumber = row,
                    SeatNumber = num,
                    Category = category
                });
            }
        }
        context.Seats.AddRange(seats);

        // 4. Örnek Etkinlik ve Yayındaki Seans
        var ev = new Event
        {
            Title = "Senfoni Orkestrası Özel Konseri",
            Description = "Yüksek eşzamanlılık testi için örnek konser etkinliği.",
            Category = "Konser",
            DurationMinutes = 120,
            Status = EventStatus.Published
        };

        var startTime = DateTime.UtcNow.AddDays(7);
        var session = new EventSession
        {
            Event = ev,
            Hall = hall,
            StartTime = startTime,
            EndTime = startTime.AddMinutes(120),
            BasePrice = 500.00m,
            Status = SessionStatus.Published
        };

        context.Events.Add(ev);
        context.EventSessions.Add(session);

        await context.SaveChangesAsync();
    }
}
