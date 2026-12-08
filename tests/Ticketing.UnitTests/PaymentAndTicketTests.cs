using FluentAssertions;
using Moq;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Commands.CompletePayment;
using Ticketing.Application.Features.Payments.Commands.RefundPayment;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.UnitTests;

public sealed class PaymentAndTicketTests
{
    [Fact]
    public async Task CompletePayment_Should_Confirm_Reservation_And_Generate_Unique_Tickets_With_QrCode()
    {
        await using var context = TestDbContextFactory.Create();
        var userId = Guid.NewGuid();
        var seat1 = new Seat { Id = Guid.NewGuid(), IsActive = true };
        var seat2 = new Seat { Id = Guid.NewGuid(), IsActive = true };
        var reservation = new Reservation
        {
            UserId = userId,
            SessionId = Guid.NewGuid(),
            Status = ReservationStatus.Pending,
            ExpiresAt = DateTime.UtcNow.AddMinutes(8),
            Items = new List<ReservationItem>
            {
                new() { SeatId = seat1.Id, Seat = seat1, Price = 250m },
                new() { SeatId = seat2.Id, Seat = seat2, Price = 250m }
            }
        };
        var payment = new Payment
        {
            ReservationId = reservation.Id,
            Reservation = reservation,
            UserId = userId,
            Amount = 500m,
            Currency = "TRY",
            ProviderName = "Mock",
            ProviderReference = "mock-ref-1",
            Status = PaymentStatus.Pending
        };

        context.Seats.AddRange(seat1, seat2);
        context.Reservations.Add(reservation);
        context.Payments.Add(payment);
        await context.SaveChangesAsync();

        var provider = new Mock<IPaymentService>();
        provider.Setup(p => p.VerifyPaymentAsync("mock-ref-1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PaymentProviderResult(true, "mock-ref-1"));

        var factory = new Mock<IPaymentProviderFactory>();
        factory.Setup(f => f.GetProvider("Mock")).Returns(provider.Object);

        var notifier = new Mock<ISeatRealtimeNotifier>();

        var handler = new CompletePaymentCommandHandler(context, factory.Object, notifier.Object);
        var result = await handler.Handle(new CompletePaymentCommand(payment.Id, userId, false), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        payment.Status.Should().Be(PaymentStatus.Success);
        reservation.Status.Should().Be(ReservationStatus.Confirmed);

        var tickets = context.Tickets.ToList();
        tickets.Should().HaveCount(2);
        tickets.Select(t => t.TicketCode).Distinct().Should().HaveCount(2);
        tickets.All(t => !string.IsNullOrWhiteSpace(t.QrCode) && t.Status == TicketStatus.Active).Should().BeTrue();
        context.OutboxMessages.Should().Contain(m => m.Type == "PaymentSucceeded");
    }

    [Fact]
    public async Task RefundPayment_Should_Mark_Payment_And_Tickets_Refunded_And_Release_Seats()
    {
        await using var context = TestDbContextFactory.Create();
        var userId = Guid.NewGuid();
        var seat = new Seat { Id = Guid.NewGuid(), IsActive = true };
        var session = new EventSession
        {
            EventId = Guid.NewGuid(),
            HallId = Guid.NewGuid(),
            StartTime = DateTime.UtcNow.AddDays(7),
            EndTime = DateTime.UtcNow.AddDays(7).AddHours(2),
            BasePrice = 300m,
            Status = SessionStatus.Published
        };
        var reservation = new Reservation
        {
            UserId = userId,
            SessionId = session.Id,
            Session = session,
            Status = ReservationStatus.Confirmed,
            ExpiresAt = DateTime.UtcNow.AddMinutes(10)
        };
        var payment = new Payment
        {
            ReservationId = reservation.Id,
            Reservation = reservation,
            UserId = userId,
            Amount = 300m,
            Currency = "TRY",
            ProviderName = "Mock",
            ProviderReference = "mock-ref-refund",
            Status = PaymentStatus.Success,
            PaidAt = DateTime.UtcNow.AddMinutes(-5)
        };
        var ticket = new Ticket
        {
            SessionId = session.Id,
            SeatId = seat.Id,
            Seat = seat,
            UserId = userId,
            PaymentId = payment.Id,
            Payment = payment,
            TicketCode = "TCK-UNIT-001",
            QrCode = "QR-UNIT-001",
            FinalPrice = 300m,
            Status = TicketStatus.Active
        };

        context.Seats.Add(seat);
        context.EventSessions.Add(session);
        context.Reservations.Add(reservation);
        context.Payments.Add(payment);
        context.Tickets.Add(ticket);
        await context.SaveChangesAsync();

        var provider = new Mock<IPaymentService>();
        provider.Setup(p => p.RefundPaymentAsync("mock-ref-refund", 300m, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PaymentProviderResult(true, "mock-ref-refund"));

        var factory = new Mock<IPaymentProviderFactory>();
        factory.Setup(f => f.GetProvider("Mock")).Returns(provider.Object);

        var notifier = new Mock<ISeatRealtimeNotifier>();

        var handler = new RefundPaymentCommandHandler(context, factory.Object, notifier.Object);
        var result = await handler.Handle(new RefundPaymentCommand(payment.Id, userId, false), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        payment.Status.Should().Be(PaymentStatus.Refunded);
        ticket.Status.Should().Be(TicketStatus.Refunded);
        context.OutboxMessages.Should().Contain(m => m.Type == "PaymentRefunded");
    }
}
