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
            var organizer1 = await context.Users
                .FirstOrDefaultAsync(u => u.Email == "organizer@ticketing.com")
                ?? await context.Users.FirstOrDefaultAsync(u => u.Role == UserRole.Organizer);

            if (organizer1 is null)
            {
                organizer1 = new User
                {
                    Email = "organizer@ticketing.com",
                    PasswordHash = passwordHasher.Hash("Organizer123!"),
                    FirstName = "Kültür Sanat",
                    LastName = "Organizasyon",
                    Role = UserRole.Organizer
                };
                context.Users.Add(organizer1);
                await context.SaveChangesAsync();
            }

            var seedEventsToUpdate = await context.Events
                .Where(e =>
                    e.Title == "Senfoni Orkestrası Özel Konseri" &&
                    (e.Status == EventStatus.Draft || e.OrganizerId == null))
                .ToListAsync();

            if (seedEventsToUpdate.Count > 0)
            {
                foreach (var seedEvent in seedEventsToUpdate)
                {
                    if (seedEvent.Status == EventStatus.Draft)
                        seedEvent.Status = EventStatus.Published;

                    if (seedEvent.OrganizerId is null)
                        seedEvent.OrganizerId = organizer1.Id;
                }
                await context.SaveChangesAsync();
            }

            var organizer2 = await context.Users
                .FirstOrDefaultAsync(u => u.Email == "organizer2@ticketing.com");

            if (organizer2 is null)
            {
                organizer2 = new User
                {
                    Email = "organizer2@ticketing.com",
                    PasswordHash = passwordHasher.Hash("Organizer123!"),
                    FirstName = "Sahne Sanatları",
                    LastName = "Yapım",
                    Role = UserRole.Organizer
                };
                context.Users.Add(organizer2);
                await context.SaveChangesAsync();
            }

            var secondEventExists = await context.Events
                .AnyAsync(e => e.OrganizerId == organizer2.Id && e.Status == EventStatus.Published);

            if (!secondEventExists)
            {
                var existingHall = await context.Halls.FirstOrDefaultAsync();
                if (existingHall is not null)
                {
                    var secondEvent = new Event
                    {
                        Title = "Klasik Tiyatro Gecesi",
                        Description = "Sahne Sanatları Yapım tarafından düzenlenen özel tiyatro gösterimi.",
                        Category = "Tiyatro",
                        DurationMinutes = 95,
                        MinimumAge = 13,
                        Status = EventStatus.Published,
                        OrganizerId = organizer2.Id
                    };

                    var secondStart = DateTime.UtcNow.AddDays(10);
                    var secondSession = new EventSession
                    {
                        Event = secondEvent,
                        HallId = existingHall.Id,
                        StartTime = secondStart,
                        EndTime = secondStart.AddMinutes(95),
                        BasePrice = 350.00m,
                        Status = SessionStatus.Published
                    };

                    context.Events.Add(secondEvent);
                    context.EventSessions.Add(secondSession);
                    await context.SaveChangesAsync();
                }
            }

            return;
        }

        // 1. Kullanıcılar (Admin, Organizatörler & Müşteri)
        var admin = new User
        {
            Email = "admin@ticketing.com",
            PasswordHash = passwordHasher.Hash("Admin123!"),
            FirstName = "Sistem",
            LastName = "Yöneticisi",
            Role = UserRole.Admin
        };

        var organizer = new User
        {
            Email = "organizer@ticketing.com",
            PasswordHash = passwordHasher.Hash("Organizer123!"),
            FirstName = "Kültür Sanat",
            LastName = "Organizasyon",
            Role = UserRole.Organizer
        };

        var secondOrganizer = new User
        {
            Email = "organizer2@ticketing.com",
            PasswordHash = passwordHasher.Hash("Organizer123!"),
            FirstName = "Sahne Sanatları",
            LastName = "Yapım",
            Role = UserRole.Organizer
        };

        var customer = new User
        {
            Email = "user@ticketing.com",
            PasswordHash = passwordHasher.Hash("User123!"),
            FirstName = "Ahmet",
            LastName = "Yılmaz",
            Role = UserRole.Customer
        };

        context.Users.AddRange(admin, organizer, secondOrganizer, customer);
        await context.SaveChangesAsync();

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

        // 4. Örnek Etkinlikler ve Yayındaki Seanslar
        var ev = new Event
        {
            Title = "Senfoni Orkestrası Özel Konseri",
            Description = "Yüksek eşzamanlılık testi için örnek konser etkinliği.",
            Category = "Konser",
            DurationMinutes = 120,
            Status = EventStatus.Published,
            OrganizerId = organizer.Id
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

        var ev2 = new Event
        {
            Title = "Klasik Tiyatro Gecesi",
            Description = "Sahne Sanatları Yapım tarafından düzenlenen özel tiyatro gösterimi.",
            Category = "Tiyatro",
            DurationMinutes = 95,
            MinimumAge = 13,
            Status = EventStatus.Published,
            OrganizerId = secondOrganizer.Id
        };

        var startTime2 = DateTime.UtcNow.AddDays(10);
        var session2 = new EventSession
        {
            Event = ev2,
            Hall = hall,
            StartTime = startTime2,
            EndTime = startTime2.AddMinutes(95),
            BasePrice = 350.00m,
            Status = SessionStatus.Published
        };

        context.Events.AddRange(ev, ev2);
        context.EventSessions.AddRange(session, session2);

        await context.SaveChangesAsync();
    }
}