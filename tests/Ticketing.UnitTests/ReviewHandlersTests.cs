using FluentAssertions;
using Ticketing.Application.Features.Reviews.Commands.CreateReview;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.UnitTests;

public sealed class ReviewHandlersTests
{
    [Fact]
    public async Task CreateReview_With_Valid_Ticket_For_Completed_Event_Should_Succeed()
    {
        await using var context = TestDbContextFactory.Create();
        var user = new User
        {
            Email = "reviewer@ticketing.com",
            PasswordHash = "hash",
            FirstName = "Ahmet",
            LastName = "Yılmaz"
        };
        var ev = new Event
        {
            OrganizerId = Guid.NewGuid(),
            Title = "Geçmiş Konser",
            Description = "Harika bir etkinlikti",
            Category = "Konser",
            DurationMinutes = 120,
            Status = EventStatus.Published
        };
        var pastSession = new EventSession
        {
            EventId = ev.Id,
            Event = ev,
            HallId = Guid.NewGuid(),
            StartTime = DateTime.UtcNow.AddDays(-2),
            EndTime = DateTime.UtcNow.AddDays(-2).AddHours(2),
            BasePrice = 200m,
            Status = SessionStatus.Published
        };
        var ticket = new Ticket
        {
            SessionId = pastSession.Id,
            Session = pastSession,
            SeatId = Guid.NewGuid(),
            UserId = user.Id,
            User = user,
            PaymentId = Guid.NewGuid(),
            TicketCode = "TCK-REV-1",
            QrCode = "QR-REV-1",
            FinalPrice = 200m,
            Status = TicketStatus.Used
        };

        context.Users.Add(user);
        context.Events.Add(ev);
        context.EventSessions.Add(pastSession);
        context.Tickets.Add(ticket);
        await context.SaveChangesAsync();

        var handler = new CreateReviewCommandHandler(context);
        var result = await handler.Handle(
            new CreateReviewCommand(ev.Id, user.Id, 5, "Ses sistemi ve organizasyon harikaydı."),
            CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value.Rating.Should().Be(5);
        context.Reviews.Should().ContainSingle(r => r.EventId == ev.Id && r.UserId == user.Id);
    }

    [Fact]
    public async Task CreateReview_Without_Ticket_Should_Fail()
    {
        await using var context = TestDbContextFactory.Create();
        var user = new User { Email = "noticket@ticketing.com", PasswordHash = "hash", FirstName = "No", LastName = "Ticket" };
        var ev = new Event
        {
            OrganizerId = Guid.NewGuid(),
            Title = "Biletsiz Etkinlik",
            Description = "Açıklama",
            Category = "Konser",
            DurationMinutes = 90,
            Status = EventStatus.Published
        };
        var pastSession = new EventSession
        {
            EventId = ev.Id,
            Event = ev,
            HallId = Guid.NewGuid(),
            StartTime = DateTime.UtcNow.AddDays(-3),
            EndTime = DateTime.UtcNow.AddDays(-3).AddHours(2),
            BasePrice = 200m,
            Status = SessionStatus.Published
        };

        context.Users.Add(user);
        context.Events.Add(ev);
        context.EventSessions.Add(pastSession);
        await context.SaveChangesAsync();

        var handler = new CreateReviewCommandHandler(context);
        var result = await handler.Handle(
            new CreateReviewCommand(ev.Id, user.Id, 4, "Biletim yok ama yorum yapıyorum."),
            CancellationToken.None);

        result.IsFailure.Should().BeTrue();
    }
}
