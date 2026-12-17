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
            await EnsureCompletedEventForReviewsAsync(context);
            await EnsureCatalogShowcaseAsync(context, passwordHasher);
            await SyncCompletedPastEventsAsync(context);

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
    
        await EnsureCompletedEventForReviewsAsync(context);
        await EnsureCatalogShowcaseAsync(context, passwordHasher);
        await SyncCompletedPastEventsAsync(context);
    }

    private static async Task EnsureCompletedEventForReviewsAsync(AppDbContext context)
    {
        const string completedTitle = "Akustik Caz Gecesi";

        var hall = await context.Halls.FirstOrDefaultAsync();
        if (hall is null) return;

        var organizer = await context.Users.FirstOrDefaultAsync(u => u.Email == "organizer@ticketing.com")
            ?? await context.Users.FirstOrDefaultAsync(u => u.Role == UserRole.Organizer);

        var completedEvent = await context.Events
            .FirstOrDefaultAsync(e => e.Title == completedTitle);

        EventSession? pastSession = completedEvent is null
            ? null
            : await context.EventSessions.FirstOrDefaultAsync(s => s.EventId == completedEvent.Id);

        if (completedEvent is null)
        {
            var pastStart = DateTime.UtcNow.AddDays(-7);
            completedEvent = new Event
            {
                Title = completedTitle,
                Description = "Tamamlanmış konser etkinliği. Bilet sahibi kullanıcılar bu etkinlik için değerlendirme ve yorum bırakabilir.",
                Category = "Konser",
                DurationMinutes = 110,
                MinimumAge = 16,
                Status = EventStatus.Completed,
                OrganizerId = organizer?.Id
            };

            pastSession = new EventSession
            {
                Event = completedEvent,
                HallId = hall.Id,
                StartTime = pastStart,
                EndTime = pastStart.AddMinutes(110),
                BasePrice = 250.00m,
                Status = SessionStatus.Completed
            };

            context.Events.Add(completedEvent);
            context.EventSessions.Add(pastSession);
            await context.SaveChangesAsync();
        }

        if (pastSession is null) return;

        var targetEmails = new[]
        {
            "user@ticketing.com",
            "organizer@ticketing.com",
            "organizer2@ticketing.com",
            "admin@ticketing.com"
        };

        var targetUsers = await context.Users
            .Where(u => targetEmails.Contains(u.Email))
            .OrderBy(u => u.Email)
            .ToListAsync();

        if (targetUsers.Count == 0) return;

        var existingTicketUserIds = await context.Tickets
            .Where(t => t.SessionId == pastSession.Id)
            .Select(t => t.UserId)
            .ToListAsync();

        var existingSeatIds = await context.Tickets
            .Where(t => t.SessionId == pastSession.Id)
            .Select(t => t.SeatId)
            .ToListAsync();

        var availableSeats = await context.Seats
            .Where(s => s.Hall.Id == hall.Id && s.IsActive && !existingSeatIds.Contains(s.Id))
            .OrderBy(s => s.RowNumber)
            .ThenBy(s => s.SeatNumber)
            .ToListAsync();

        int seatIdx = 0;
        foreach (var usr in targetUsers)
        {
            if (existingTicketUserIds.Contains(usr.Id)) continue;
            if (seatIdx >= availableSeats.Count) break;

            var seat = availableSeats[seatIdx++];
            var reservation = new Reservation
            {
                UserId = usr.Id,
                SessionId = pastSession.Id,
                Status = ReservationStatus.Confirmed,
                ExpiresAt = pastSession.StartTime.AddDays(-1)
            };

            var payment = new Payment
            {
                Reservation = reservation,
                UserId = usr.Id,
                Amount = 250.00m,
                Currency = "TRY",
                ProviderName = "Seed",
                ProviderReference = $"SEED-HIST-{Guid.NewGuid():N}"[..24],
                Status = PaymentStatus.Success,
                PaidAt = pastSession.StartTime.AddDays(-2)
            };

            var suffix = Guid.NewGuid().ToString("N")[..8].ToUpperInvariant();
            var ticket = new Ticket
            {
                SessionId = pastSession.Id,
                SeatId = seat.Id,
                UserId = usr.Id,
                Payment = payment,
                TicketCode = $"BLT-HIST-{suffix}",
                QrCode = $"BLT-HIST-{suffix}",
                FinalPrice = 250.00m,
                Status = TicketStatus.Used,
                IssuedAt = pastSession.StartTime.AddDays(-2)
            };

            context.Reservations.Add(reservation);
            context.Payments.Add(payment);
            context.Tickets.Add(ticket);
        }

        await context.SaveChangesAsync();
    }

    private static async Task SyncCompletedPastEventsAsync(AppDbContext context)
    {
        var nowUtc = DateTime.UtcNow;
        var hasChanges = false;

        var pastPublishedSessions = await context.EventSessions
            .Where(s => s.Status == SessionStatus.Published && s.EndTime <= nowUtc)
            .ToListAsync();

        foreach (var session in pastPublishedSessions)
        {
            session.Status = SessionStatus.Completed;
            hasChanges = true;
        }

        var pastPublishedEvents = await context.Events
            .Include(e => e.EventSessions)
            .Where(e =>
                e.Status == EventStatus.Published &&
                e.EventSessions.Any() &&
                e.EventSessions.All(s => s.EndTime <= nowUtc))
            .ToListAsync();

        foreach (var ev in pastPublishedEvents)
        {
            ev.Status = EventStatus.Completed;
            hasChanges = true;
            foreach (var session in ev.EventSessions.Where(s => s.EndTime <= nowUtc && s.Status != SessionStatus.Cancelled))
            {
                if (session.Status != SessionStatus.Completed)
                {
                    session.Status = SessionStatus.Completed;
                }
            }
        }

        if (hasChanges)
        {
            await context.SaveChangesAsync();
        }
    }

    private static async Task EnsureCatalogShowcaseAsync(AppDbContext context, IPasswordHasher passwordHasher)
    {
        var org1 = await EnsureOrganizerAsync(
            context, passwordHasher, "organizer@ticketing.com", "Kültür Sanat", "Organizasyon", "Organizer123!");
        var org2 = await EnsureOrganizerAsync(
            context, passwordHasher, "organizer2@ticketing.com", "Sahne Sanatları", "Yapım", "Organizer123!");
        var org3 = await EnsureOrganizerAsync(
            context, passwordHasher, "organizer3@ticketing.com", "Deniz", "Kaya", "Organizer123!");
        var org4 = await EnsureOrganizerAsync(
            context, passwordHasher, "organizer4@ticketing.com", "Selin", "Arslan", "Organizer123!");

        var zorluHall = await context.Halls
            .Include(h => h.Venue)
            .FirstOrDefaultAsync(h => h.Venue.Name == "Zorlu PSM")
            ?? await context.Halls.FirstOrDefaultAsync();

        var harbiyeHall = await EnsureVenueAndHallWithSeatsAsync(
            context,
            venueName: "Harbiye Cemil Topuzlu Açıkhava",
            city: "İstanbul",
            address: "Harbiye Mah. Taşkışla Cad. Şişli",
            hallName: "Açıkhava Sahnesi",
            rows: new[]
            {
                ("A", SeatCategory.Vip),
                ("B", SeatCategory.Standard),
                ("C", SeatCategory.Standard),
                ("D", SeatCategory.Balcony)
            },
            seatsPerRow: 10);

        var csoHall = await EnsureVenueAndHallWithSeatsAsync(
            context,
            venueName: "CSO Ada Ankara",
            city: "Ankara",
            address: "Talatpaşa Bulvarı No:38 Altındağ",
            hallName: "Ana Salon",
            rows: new[]
            {
                ("A", SeatCategory.Vip),
                ("B", SeatCategory.Standard),
                ("C", SeatCategory.Balcony)
            },
            seatsPerRow: 10);

        var primaryHall = zorluHall ?? harbiyeHall;
        var nowUtc = DateTime.UtcNow;

        var showcaseSpecs = new[]
        {
            new ShowcaseEventSpec(
                Title: "Mor ve Ötesi Senfonik",
                Description: "Mor ve Ötesi'nin sevilen şarkılarının senfonik düzenlemelerle sahnelendiği özel konser gecesi.",
                Category: "Konser",
                DurationMinutes: 120,
                MinimumAge: 13,
                OrganizerId: org1.Id,
                HallId: primaryHall.Id,
                DaysAhead: 3,
                StartHourUtc: 17,
                BasePrice: 750.00m),
            new ShowcaseEventSpec(
                Title: "Cem Yılmaz — CMXXIV",
                Description: "Cem Yılmaz'ın yeni tek kişilik stand-up gösterisi ile kahkaha dolu akşam.",
                Category: "StandUp",
                DurationMinutes: 130,
                MinimumAge: 16,
                OrganizerId: org3.Id,
                HallId: primaryHall.Id,
                DaysAhead: 5,
                StartHourUtc: 18,
                BasePrice: 900.00m),
            new ShowcaseEventSpec(
                Title: "Bir Delinin Hatıra Defteri",
                Description: "Nikolay Gogol'un ölümsüz eserinden uyarlanan tek kişilik klasik tiyatro oyunu.",
                Category: "Tiyatro",
                DurationMinutes: 90,
                MinimumAge: 13,
                OrganizerId: org2.Id,
                HallId: csoHall.Id,
                DaysAhead: 8,
                StartHourUtc: 17,
                BasePrice: 420.00m),
            new ShowcaseEventSpec(
                Title: "Fazıl Say Piyano Resitali",
                Description: "Dünyaca ünlü piyanist Fazıl Say'dan seçkin klasik ve çağdaş eserler resitali.",
                Category: "Konser",
                DurationMinutes: 100,
                MinimumAge: 7,
                OrganizerId: org4.Id,
                HallId: csoHall.Id,
                DaysAhead: 18,
                StartHourUtc: 17,
                BasePrice: 650.00m),
            new ShowcaseEventSpec(
                Title: "Duman Açıkhava Konseri",
                Description: "Yıldızların altında yüksek enerjili Duman açıkhava konseri.",
                Category: "Konser",
                DurationMinutes: 135,
                MinimumAge: 16,
                OrganizerId: org3.Id,
                HallId: harbiyeHall.Id,
                DaysAhead: 26,
                StartHourUtc: 18,
                BasePrice: 600.00m),
            new ShowcaseEventSpec(
                Title: "Kürk Mantolu Madonna",
                Description: "Sabahattin Ali'nin unutulmaz romanından sahneye uyarlanan tiyatro gösterisi.",
                Category: "Tiyatro",
                DurationMinutes: 110,
                MinimumAge: 13,
                OrganizerId: org2.Id,
                HallId: primaryHall.Id,
                DaysAhead: 38,
                StartHourUtc: 17,
                BasePrice: 480.00m),
            new ShowcaseEventSpec(
                Title: "İstanbul Caz Akşamları",
                Description: "Yerli ve uluslararası caz sanatçılarını buluşturan çok sahneli şehir festivali.",
                Category: "Festival",
                DurationMinutes: 180,
                MinimumAge: 18,
                OrganizerId: org4.Id,
                HallId: harbiyeHall.Id,
                DaysAhead: 52,
                StartHourUtc: 16,
                BasePrice: 550.00m)
        };

        var existingTitles = await context.Events
            .AsNoTracking()
            .Select(e => e.Title)
            .ToListAsync();
        var existingSet = new HashSet<string>(existingTitles, StringComparer.OrdinalIgnoreCase);

        var addedAny = false;
        foreach (var spec in showcaseSpecs)
        {
            if (existingSet.Contains(spec.Title))
                continue;

            var startDate = nowUtc.Date.AddDays(spec.DaysAhead).AddHours(spec.StartHourUtc);
            var ev = new Event
            {
                Title = spec.Title,
                Description = spec.Description,
                Category = spec.Category,
                DurationMinutes = spec.DurationMinutes,
                MinimumAge = spec.MinimumAge,
                Status = EventStatus.Published,
                OrganizerId = spec.OrganizerId
            };

            var session = new EventSession
            {
                Event = ev,
                HallId = spec.HallId,
                StartTime = startDate,
                EndTime = startDate.AddMinutes(spec.DurationMinutes),
                BasePrice = spec.BasePrice,
                Status = SessionStatus.Published
            };

            context.Events.Add(ev);
            context.EventSessions.Add(session);
            addedAny = true;
        }

        if (addedAny)
        {
            await context.SaveChangesAsync();
        }
    }

    private static async Task<User> EnsureOrganizerAsync(
        AppDbContext context,
        IPasswordHasher passwordHasher,
        string email,
        string firstName,
        string lastName,
        string password)
    {
        var existing = await context.Users.FirstOrDefaultAsync(u => u.Email == email);
        if (existing is not null)
            return existing;

        var organizer = new User
        {
            Email = email,
            PasswordHash = passwordHasher.Hash(password),
            FirstName = firstName,
            LastName = lastName,
            Role = UserRole.Organizer
        };
        context.Users.Add(organizer);
        await context.SaveChangesAsync();
        return organizer;
    }

    private static async Task<Hall> EnsureVenueAndHallWithSeatsAsync(
        AppDbContext context,
        string venueName,
        string city,
        string address,
        string hallName,
        (string Row, SeatCategory Category)[] rows,
        int seatsPerRow)
    {
        var venue = await context.Venues.FirstOrDefaultAsync(v => v.Name == venueName);
        if (venue is null)
        {
            venue = new Venue
            {
                Name = venueName,
                City = city,
                Address = address
            };
            context.Venues.Add(venue);
            await context.SaveChangesAsync();
        }

        var hall = await context.Halls.FirstOrDefaultAsync(h => h.VenueId == venue.Id && h.Name == hallName);
        if (hall is null)
        {
            hall = new Hall
            {
                VenueId = venue.Id,
                Name = hallName,
                TotalCapacity = rows.Length * seatsPerRow
            };
            context.Halls.Add(hall);
            await context.SaveChangesAsync();
        }

        var hasSeats = await context.Seats.AnyAsync(s => s.HallId == hall.Id);
        if (!hasSeats)
        {
            var seats = new List<Seat>(rows.Length * seatsPerRow);
            foreach (var (row, category) in rows)
            {
                for (int num = 1; num <= seatsPerRow; num++)
                {
                    seats.Add(new Seat
                    {
                        HallId = hall.Id,
                        RowNumber = row,
                        SeatNumber = num,
                        Category = category,
                        IsActive = true
                    });
                }
            }
            context.Seats.AddRange(seats);
            await context.SaveChangesAsync();
        }

        return hall;
    }

    private sealed record ShowcaseEventSpec(
        string Title,
        string Description,
        string Category,
        int DurationMinutes,
        int MinimumAge,
        Guid OrganizerId,
        Guid HallId,
        int DaysAhead,
        int StartHourUtc,
        decimal BasePrice);
}