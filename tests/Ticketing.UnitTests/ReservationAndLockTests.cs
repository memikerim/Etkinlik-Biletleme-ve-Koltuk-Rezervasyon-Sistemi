using FluentAssertions;
using Microsoft.Extensions.Logging;
using Moq;
using StackExchange.Redis;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Commands.CreateReservation;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;
using Ticketing.Infrastructure.BackgroundJobs;
using Ticketing.Infrastructure.Caching;

namespace Ticketing.UnitTests;

public sealed class ReservationAndLockTests
{
    [Fact]
    public async Task SeatLock_Acquire_And_Release_Should_Respect_Redis_Result()
    {
        var dbMock = new Mock<IDatabase>();
        dbMock.Setup(d => d.StringSetAsync(
                It.IsAny<RedisKey>(),
                It.IsAny<RedisValue>(),
                It.IsAny<TimeSpan?>(),
                When.NotExists))
            .ReturnsAsync(true);

        dbMock.Setup(d => d.ScriptEvaluateAsync(
                It.IsAny<string>(),
                It.IsAny<RedisKey[]>(),
                It.IsAny<RedisValue[]>(),
                It.IsAny<CommandFlags>()))
            .ReturnsAsync(RedisResult.Create(1));

        var muxMock = new Mock<IConnectionMultiplexer>();
        muxMock.Setup(m => m.GetDatabase(It.IsAny<int>(), It.IsAny<object>())).Returns(dbMock.Object);

        var lockService = new RedisDistributedLockService(muxMock.Object);

        var token = await lockService.AcquireLockAsync("seat:lock:1", TimeSpan.FromSeconds(15));
        token.Should().NotBeNullOrWhiteSpace();

        var released = await lockService.ReleaseLockAsync("seat:lock:1", token!);
        released.Should().BeTrue();
    }

    [Fact]
    public async Task CreateReservation_Should_Lock_Seat_Create_Pending_Reservation_And_Notify()
    {
        await using var context = TestDbContextFactory.Create();
        var userId = Guid.NewGuid();
        var hall = new Hall { Id = Guid.NewGuid() };
        var seat = new Seat { Id = Guid.NewGuid(), HallId = hall.Id, Hall = hall, IsActive = true };
        var ev = new Event
        {
            OrganizerId = Guid.NewGuid(),
            Title = "Senfoni Konseri",
            Description = "Klasik müzik",
            Category = "Konser",
            DurationMinutes = 90,
            Status = EventStatus.Published
        };
        var session = new EventSession
        {
            EventId = ev.Id,
            Event = ev,
            HallId = hall.Id,
            Hall = hall,
            StartTime = DateTime.UtcNow.AddDays(5),
            EndTime = DateTime.UtcNow.AddDays(5).AddHours(2),
            BasePrice = 400m,
            Status = SessionStatus.Published
        };

        context.Halls.Add(hall);
        context.Seats.Add(seat);
        context.Events.Add(ev);
        context.EventSessions.Add(session);
        await context.SaveChangesAsync();

        var lockService = new Mock<IDistributedLockService>();
        lockService.Setup(l => l.AcquireLockAsync(It.IsAny<string>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync("lock-token-1");
        lockService.Setup(l => l.ReleaseLockAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);

        var notifier = new Mock<ISeatRealtimeNotifier>();

        var handler = new CreateReservationCommandHandler(context, lockService.Object, notifier.Object);
        var result = await handler.Handle(
            new CreateReservationCommand(userId, session.Id, [seat.Id], "idem-unit-1"),
            CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        context.Reservations.Should().ContainSingle(r => r.UserId == userId && r.Status == ReservationStatus.Pending);
        notifier.Verify(
            n => n.NotifySeatsLockedAsync(session.Id, It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task ReservationExpirationJob_Should_Expire_Overdue_Pending_Reservation()
    {
        await using var context = TestDbContextFactory.Create();
        var sessionId = Guid.NewGuid();
        var seatId = Guid.NewGuid();
        var reservation = new Reservation
        {
            UserId = Guid.NewGuid(),
            SessionId = sessionId,
            Status = ReservationStatus.Pending,
            ExpiresAt = DateTime.UtcNow.AddMinutes(-2),
            Items = new List<ReservationItem>
            {
                new() { SeatId = seatId, Price = 300m }
            }
        };
        context.Reservations.Add(reservation);
        await context.SaveChangesAsync();

        var notifier = new Mock<ISeatRealtimeNotifier>();
        var logger = new Mock<ILogger<ReservationExpirationJob>>();
        var job = new ReservationExpirationJob(context, notifier.Object, logger.Object);

        await job.ExpirePendingReservationsAsync(CancellationToken.None);

        reservation.Status.Should().Be(ReservationStatus.Expired);
        context.OutboxMessages.Should().ContainSingle(m => m.Type == "ReservationExpired");
        notifier.Verify(
            n => n.NotifyReservationExpiredAsync(sessionId, reservation.Id, It.IsAny<IReadOnlyCollection<Guid>>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }
}
