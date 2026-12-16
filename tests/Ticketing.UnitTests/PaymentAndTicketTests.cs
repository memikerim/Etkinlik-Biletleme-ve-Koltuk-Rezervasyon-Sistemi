using System.Net;
using System.Text;
using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Commands.CompletePayment;
using Ticketing.Application.Features.Payments.Commands.RefundPayment;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;
using Ticketing.Infrastructure.Payments;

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

    [Fact]
    public async Task StripeTestProvider_WithoutSecretKey_Should_Approve_4242_And_Decline_4000_In_SandboxMode()
    {
        var provider = new StripeTestPaymentProvider(
            Options.Create(new StripeSettings { SecretKey = "" }),
            NullLogger<StripeTestPaymentProvider>.Instance);

        var futureExpiry = DateTime.UtcNow.AddYears(3).ToString("MM/yy", System.Globalization.CultureInfo.InvariantCulture);

        var approvedCreate = await provider.CreatePaymentAsync(new PaymentProviderRequest(
            Guid.NewGuid(),
            Guid.NewGuid(),
            500m,
            "TRY",
            "idem-ok",
            new PaymentCardDetails("Ahmet Yılmaz", "4242 4242 4242 4242", futureExpiry, "424")));

        approvedCreate.IsSuccess.Should().BeTrue();
        approvedCreate.ProviderReference.Should().StartWith("pi_sandbox_");

        var approvedVerify = await provider.VerifyPaymentAsync(approvedCreate.ProviderReference);
        approvedVerify.IsSuccess.Should().BeTrue();

        var refund = await provider.RefundPaymentAsync(approvedCreate.ProviderReference, 500m);
        refund.IsSuccess.Should().BeTrue();
        refund.ProviderReference.Should().StartWith("re_sandbox_");

        var declinedCreate = await provider.CreatePaymentAsync(new PaymentProviderRequest(
            Guid.NewGuid(),
            Guid.NewGuid(),
            500m,
            "TRY",
            "idem-decline",
            new PaymentCardDetails("Ahmet Yılmaz", "4000 0000 0000 0002", futureExpiry, "002")));

        declinedCreate.IsSuccess.Should().BeTrue();
        declinedCreate.ProviderReference.Should().StartWith("pi_sandbox_declined_");

        var declinedVerify = await provider.VerifyPaymentAsync(declinedCreate.ProviderReference);
        declinedVerify.IsSuccess.Should().BeFalse();
        declinedVerify.ErrorMessage.Should().Contain("reddedildi");
    }

    [Fact]
    public async Task StripeTestProvider_Should_Reject_InvalidLuhn_ExpiredDate_And_InvalidCvc()
    {
        var provider = new StripeTestPaymentProvider(
            Options.Create(new StripeSettings { SecretKey = null }),
            NullLogger<StripeTestPaymentProvider>.Instance);

        var futureExpiry = DateTime.UtcNow.AddYears(2).ToString("MM/yy", System.Globalization.CultureInfo.InvariantCulture);

        var badLuhn = await provider.CreatePaymentAsync(new PaymentProviderRequest(
            Guid.NewGuid(),
            Guid.NewGuid(),
            250m,
            "TRY",
            null,
            new PaymentCardDetails("Test User", "4242 4242 4242 4243", futureExpiry, "123")));
        badLuhn.IsSuccess.Should().BeFalse();
        badLuhn.ErrorMessage.Should().Contain("Luhn");

        var expired = await provider.CreatePaymentAsync(new PaymentProviderRequest(
            Guid.NewGuid(),
            Guid.NewGuid(),
            250m,
            "TRY",
            null,
            new PaymentCardDetails("Test User", "4242 4242 4242 4242", "01/20", "123")));
        expired.IsSuccess.Should().BeFalse();

        var badCvc = await provider.CreatePaymentAsync(new PaymentProviderRequest(
            Guid.NewGuid(),
            Guid.NewGuid(),
            250m,
            "TRY",
            null,
            new PaymentCardDetails("Test User", "4242 4242 4242 4242", futureExpiry, "12")));
        badCvc.IsSuccess.Should().BeFalse();
    }

    [Fact]
    public async Task StripeTestProvider_WithTestSecretKey_Should_Call_StripePaymentIntentsApi()
    {
        var handler = new StubStripeHttpMessageHandler();
        using var httpClient = new HttpClient(handler)
        {
            BaseAddress = new Uri("https://api.stripe.com/")
        };

        var provider = new StripeTestPaymentProvider(
            Options.Create(new StripeSettings { SecretKey = "sk_test_unit_123456" }),
            NullLogger<StripeTestPaymentProvider>.Instance,
            httpClient);

        var futureExpiry = DateTime.UtcNow.AddYears(3).ToString("MM/yy", System.Globalization.CultureInfo.InvariantCulture);

        var created = await provider.CreatePaymentAsync(new PaymentProviderRequest(
            Guid.NewGuid(),
            Guid.NewGuid(),
            350m,
            "TRY",
            "idem-stripe-1",
            new PaymentCardDetails("Test User", "4242 4242 4242 4242", futureExpiry, "424")));

        created.IsSuccess.Should().BeTrue();
        created.ProviderReference.Should().Be("pi_test_987654321");

        var verified = await provider.VerifyPaymentAsync("pi_test_987654321");
        verified.IsSuccess.Should().BeTrue();
        handler.CalledPaths.Should().Contain("/v1/payment_intents");
        handler.CalledPaths.Should().Contain("/v1/payment_intents/pi_test_987654321");
        handler.CalledPaths.Should().Contain("/v1/payment_intents/pi_test_987654321/confirm");
    }

    private sealed class StubStripeHttpMessageHandler : HttpMessageHandler
    {
        public List<string> CalledPaths { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var path = request.RequestUri?.AbsolutePath ?? string.Empty;
            CalledPaths.Add(path);

            var json = path switch
            {
                "/v1/payment_intents" => """{"id":"pi_test_987654321","status":"requires_confirmation"}""",
                "/v1/payment_intents/pi_test_987654321" => """{"id":"pi_test_987654321","status":"requires_confirmation"}""",
                "/v1/payment_intents/pi_test_987654321/confirm" => """{"id":"pi_test_987654321","status":"succeeded"}""",
                _ => """{"id":"re_test_1","status":"succeeded"}"""
            };

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            });
        }
    }
}
