using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Ticketing.Persistence.Context;

namespace Ticketing.IntegrationTests;

public sealed class TicketingFlowIntegrationTests : IClassFixture<TicketingApiFactory>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly TicketingApiFactory _factory;
    private readonly HttpClient _client;

    private string? _adminToken;
    private string? _user1Token;
    private string? _user2Token;

    public TicketingFlowIntegrationTests(TicketingApiFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    // 1. Register ve Login
    [Fact]
    public async Task Register_And_Login_Should_Return_AccessToken()
    {
        var email = $"int_reg_{Guid.NewGuid():N}@ticketing.com";

        var regResp = await _client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "Password123!",
            firstName = "Integration",
            lastName = "Tester"
        });
        regResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var regBody = await regResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        regBody.GetProperty("accessToken").GetString().Should().NotBeNullOrWhiteSpace();

        var loginResp = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email,
            password = "Password123!"
        });
        loginResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var loginBody = await loginResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        loginBody.GetProperty("accessToken").GetString().Should().NotBeNullOrWhiteSpace();
    }

    // 2. Etkinlik Oluşturma + 3. Etkinlik Yayınlama
    [Fact]
    public async Task CreateEvent_And_PublishEvent_Should_Succeed()
    {
        var adminClient = await CreateAuthorizedClientAsync(await GetAdminTokenAsync());

        var createResp = await adminClient.PostAsJsonAsync("/api/v1/events", new
        {
            title = $"Integration Konseri {Guid.NewGuid():N}",
            description = "Testcontainers entegrasyon testi etkinliği",
            category = "Konser",
            durationMinutes = 120,
            minimumAge = 18,
            posterUrl = (string?)null
        });
        createResp.StatusCode.Should().Be(HttpStatusCode.Created);

        var created = await createResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var eventId = created.GetProperty("id").GetGuid();

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var hallId = await db.Halls.Select(h => h.Id).FirstAsync();

        var start = DateTime.UtcNow.AddDays(30);
        var sessionResp = await adminClient.PostAsJsonAsync($"/api/v1/events/{eventId}/sessions", new
        {
            hallId,
            startTime = start,
            endTime = start.AddHours(2),
            basePrice = 350m
        });
        sessionResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var publishResp = await adminClient.PostAsync($"/api/v1/events/{eventId}/publish", null);
        publishResp.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    // 4. Rezervasyon Oluşturma
    [Fact]
    public async Task CreateReservation_Should_Succeed_And_Lock_Seat()
    {
        var userClient = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var (sessionId, seatId) = await FindAvailableSeatAsync();

        var resResp = await userClient.PostAsJsonAsync("/api/v1/reservations", new
        {
            sessionId,
            seatIds = new[] { seatId }
        });
        resResp.StatusCode.Should().BeOneOf(HttpStatusCode.OK, HttpStatusCode.Created);

        var resBody = await resResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var reservationId = resBody.GetProperty("reservationId").GetGuid();
        reservationId.Should().NotBeEmpty();

        // Temizlik: sonraki testler için iptal et
        await userClient.PostAsync($"/api/v1/reservations/{reservationId}/cancel", null);
    }

    // 5. Aynı Koltuğu İki Kullanıcının Eş Zamanlı Almaya Çalışması
    [Fact]
    public async Task Concurrent_Reservation_For_Same_Seat_Should_Allow_Only_One_User()
    {
        var client1 = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var client2 = await CreateAuthorizedClientAsync(await GetUser2TokenAsync());
        var (sessionId, seatId) = await FindAvailableSeatAsync();

        var payload = new { sessionId, seatIds = new[] { seatId } };
        var tasks = new[]
        {
            client1.PostAsJsonAsync("/api/v1/reservations", payload),
            client2.PostAsJsonAsync("/api/v1/reservations", payload)
        };

        var responses = await Task.WhenAll(tasks);

        var successCount = responses.Count(r => r.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);
        var conflictCount = responses.Count(r => r.StatusCode == HttpStatusCode.Conflict);

        successCount.Should().Be(1, "aynı koltuk için yalnızca bir kullanıcı başarılı olmalı");
        conflictCount.Should().Be(1, "diğer kullanıcı 409 Conflict almalı");
    }

    // 6. Süresi Dolmuş Rezervasyonda Ödeme
    [Fact]
    public async Task CompletePayment_On_Expired_Reservation_Should_Return_Conflict()
    {
        var userClient = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var (sessionId, seatId) = await FindAvailableSeatAsync();

        var resResp = await userClient.PostAsJsonAsync("/api/v1/reservations", new
        {
            sessionId,
            seatIds = new[] { seatId }
        });
        resResp.EnsureSuccessStatusCode();
        var reservationId = (await resResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("reservationId").GetGuid();

        var payResp = await userClient.PostAsJsonAsync("/api/v1/payments", new
        {
            reservationId,
            provider = "Mock"
        });
        payResp.EnsureSuccessStatusCode();
        var paymentId = (await payResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("paymentId").GetGuid();

        // Rezervasyon süresini geçmişe çek
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var reservation = await db.Reservations.SingleAsync(r => r.Id == reservationId);
            reservation.ExpiresAt = DateTime.UtcNow.AddMinutes(-5);
            await db.SaveChangesAsync();
        }

        var completeResp = await userClient.PostAsync($"/api/v1/payments/{paymentId}/complete", null);
        completeResp.StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    // 7. Başarılı Ödeme Sonrası Bilet Oluşturma
    [Fact]
    public async Task CompletePayment_Should_Succeed_And_Generate_Tickets()
    {
        var userClient = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var (sessionId, seatId) = await FindAvailableSeatAsync();

        var resResp = await userClient.PostAsJsonAsync("/api/v1/reservations", new
        {
            sessionId,
            seatIds = new[] { seatId }
        });
        resResp.EnsureSuccessStatusCode();
        var reservationId = (await resResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("reservationId").GetGuid();

        var payResp = await userClient.PostAsJsonAsync("/api/v1/payments", new
        {
            reservationId,
            provider = "Mock"
        });
        payResp.EnsureSuccessStatusCode();
        var paymentId = (await payResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("paymentId").GetGuid();

        var completeResp = await userClient.PostAsync($"/api/v1/payments/{paymentId}/complete", null);
        completeResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var body = await completeResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        body.GetProperty("status").GetString().Should().Be("Success");
        body.GetProperty("tickets").GetArrayLength().Should().Be(1);
    }

    // 8. Başarısız Ödeme Sonrası Koltuk Serbest Bırakma
    [Fact]
    public async Task FailPayment_Should_Release_Seat()
    {
        var userClient = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var (sessionId, seatId) = await FindAvailableSeatAsync();

        var resResp = await userClient.PostAsJsonAsync("/api/v1/reservations", new
        {
            sessionId,
            seatIds = new[] { seatId }
        });
        resResp.EnsureSuccessStatusCode();
        var reservationId = (await resResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("reservationId").GetGuid();

        var payResp = await userClient.PostAsJsonAsync("/api/v1/payments", new
        {
            reservationId,
            provider = "Mock"
        });
        payResp.EnsureSuccessStatusCode();
        var paymentId = (await payResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("paymentId").GetGuid();

        var failResp = await userClient.PostAsync($"/api/v1/payments/{paymentId}/fail", null);
        failResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var status = await GetSeatStatusAsync(sessionId, seatId);
        status.Should().Be("Available");
    }

    // 9. İade İşlemi
    [Fact]
    public async Task RefundPayment_Should_Refund_And_Release_Seat()
    {
        var userClient = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var (sessionId, seatId) = await FindAvailableSeatAsync();

        var resResp = await userClient.PostAsJsonAsync("/api/v1/reservations", new
        {
            sessionId,
            seatIds = new[] { seatId }
        });
        resResp.EnsureSuccessStatusCode();
        var reservationId = (await resResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("reservationId").GetGuid();

        var payResp = await userClient.PostAsJsonAsync("/api/v1/payments", new
        {
            reservationId,
            provider = "Mock"
        });
        payResp.EnsureSuccessStatusCode();
        var paymentId = (await payResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions))
            .GetProperty("paymentId").GetGuid();

        (await userClient.PostAsync($"/api/v1/payments/{paymentId}/complete", null)).EnsureSuccessStatusCode();

        var refundResp = await userClient.PostAsync($"/api/v1/payments/{paymentId}/refund", null);
        refundResp.StatusCode.Should().Be(HttpStatusCode.OK);

        var refundBody = await refundResp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        refundBody.GetProperty("status").GetString().Should().Be("Refunded");

        var seatStatus = await GetSeatStatusAsync(sessionId, seatId);
        seatStatus.Should().Be("Available");
    }

    // 10. Yetkisiz Erişim (Anonim -> 401, Normal Kullanıcı -> 403)
    [Fact]
    public async Task Unauthorized_Access_To_Admin_Endpoint_Should_Be_Rejected()
    {
        var anonResp = await _client.GetAsync("/api/v1/admin/outbox");
        anonResp.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var userClient = await CreateAuthorizedClientAsync(await GetUser1TokenAsync());
        var forbiddenResp = await userClient.GetAsync("/api/v1/admin/outbox");
        forbiddenResp.StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    // --- Yardımcı Metotlar ---

    private async Task<string> GetAdminTokenAsync()
    {
        if (!string.IsNullOrWhiteSpace(_adminToken)) return _adminToken;

        var resp = await _client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = "admin@ticketing.com",
            password = "Admin123!"
        });
        resp.EnsureSuccessStatusCode();
        var body = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        _adminToken = body.GetProperty("accessToken").GetString()!;
        return _adminToken;
    }

    private async Task<string> GetUser1TokenAsync()
    {
        if (!string.IsNullOrWhiteSpace(_user1Token)) return _user1Token;
        _user1Token = await RegisterUserAsync($"int_u1_{Guid.NewGuid():N}@ticketing.com");
        return _user1Token;
    }

    private async Task<string> GetUser2TokenAsync()
    {
        if (!string.IsNullOrWhiteSpace(_user2Token)) return _user2Token;
        _user2Token = await RegisterUserAsync($"int_u2_{Guid.NewGuid():N}@ticketing.com");
        return _user2Token;
    }

    private async Task<string> RegisterUserAsync(string email)
    {
        var resp = await _client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "Password123!",
            firstName = "Test",
            lastName = "User"
        });
        resp.EnsureSuccessStatusCode();
        var body = await resp.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        return body.GetProperty("accessToken").GetString()!;
    }

    private Task<HttpClient> CreateAuthorizedClientAsync(string token)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return Task.FromResult(client);
    }

    private async Task<(Guid SessionId, Guid SeatId)> FindAvailableSeatAsync()
    {
        var sessions = await _client.GetFromJsonAsync<List<JsonElement>>("/api/v1/events/sessions", JsonOptions)
            ?? throw new InvalidOperationException("Seans listesi alınamadı.");

        var now = DateTime.UtcNow;
        foreach (var s in sessions)
        {
            var startTime = s.GetProperty("startTime").GetDateTime();
            if (startTime <= now) continue;

            var sessionId = s.GetProperty("sessionId").GetGuid();
            var avail = await _client.GetFromJsonAsync<JsonElement>($"/api/v1/event-sessions/{sessionId}/seat-availability", JsonOptions);
            foreach (var seat in avail.GetProperty("seats").EnumerateArray())
            {
                if (seat.GetProperty("status").GetString() == "Available")
                    return (sessionId, seat.GetProperty("seatId").GetGuid());
            }
        }

        throw new InvalidOperationException("Müsait koltuklu ileri tarihli seans bulunamadı.");
    }

    private async Task<string> GetSeatStatusAsync(Guid sessionId, Guid seatId)
    {
        var avail = await _client.GetFromJsonAsync<JsonElement>($"/api/v1/event-sessions/{sessionId}/seat-availability", JsonOptions);
        foreach (var seat in avail.GetProperty("seats").EnumerateArray())
        {
            if (seat.GetProperty("seatId").GetGuid() == seatId)
                return seat.GetProperty("status").GetString()!;
        }
        return "NotFound";
    }
}
