using FluentAssertions;
using Moq;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Commands.CreateEvent;
using Ticketing.Application.Features.Events.Commands.PublishEvent;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.UnitTests;

public sealed class EventHandlersTests
{
    [Fact]
    public async Task CreateEvent_Should_Persist_Draft_Event_And_Invalidate_Cache()
    {
        await using var context = TestDbContextFactory.Create();
        var cache = new Mock<ICacheService>();
        var organizerId = Guid.NewGuid();

        var handler = new CreateEventCommandHandler(context, cache.Object);
        var command = new CreateEventCommand(
            organizerId,
            "Rock Festivali",
            "Açık hava konseri",
            "Konser",
            150,
            18,
            null);

        var result = await handler.Handle(command, CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value.Title.Should().Be("Rock Festivali");
        context.Events.Should().ContainSingle(e => e.OrganizerId == organizerId && e.Status == EventStatus.Draft);
    }

    [Fact]
    public async Task PublishEvent_With_Valid_Session_Should_Change_Status_To_Published()
    {
        await using var context = TestDbContextFactory.Create();
        var cache = new Mock<ICacheService>();
        var organizerId = Guid.NewGuid();

        var ev = new Event
        {
            OrganizerId = organizerId,
            Title = "Tiyatro Gecesi",
            Description = "İki perdelik oyun",
            Category = "Tiyatro",
            DurationMinutes = 120,
            MinimumAge = 12,
            Status = EventStatus.Draft
        };
        var hall = new Hall { Id = Guid.NewGuid() };
        var session = new EventSession
        {
            EventId = ev.Id,
            Event = ev,
            HallId = hall.Id,
            Hall = hall,
            StartTime = DateTime.UtcNow.AddDays(10),
            EndTime = DateTime.UtcNow.AddDays(10).AddHours(2),
            BasePrice = 250m,
            Status = SessionStatus.Draft
        };
        context.Halls.Add(hall);
        context.Events.Add(ev);
        context.EventSessions.Add(session);
        await context.SaveChangesAsync();

        var handler = new PublishEventCommandHandler(context, cache.Object);

        var result = await handler.Handle(new PublishEventCommand(ev.Id, organizerId, false), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        ev.Status.Should().Be(EventStatus.Published);
        session.Status.Should().Be(SessionStatus.Published);
    }
}

