using FluentAssertions;
using Moq;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Auth.Commands.Login;
using Ticketing.Application.Features.Auth.Commands.RefreshToken;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.UnitTests;

public sealed class AuthHandlersTests
{
    [Fact]
    public async Task Login_With_Valid_Credentials_Should_Return_Tokens()
    {
        await using var context = TestDbContextFactory.Create();
        var user = new User
        {
            Email = "user@ticketing.com",
            PasswordHash = "hashed-pwd",
            FirstName = "Test",
            LastName = "User",
            Role = UserRole.Customer
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(h => h.Verify("Password123!", "hashed-pwd")).Returns(true);

        var jwt = new Mock<IJwtProvider>();
        jwt.Setup(j => j.GenerateToken(It.IsAny<User>())).Returns("access-token-123");
        jwt.Setup(j => j.GenerateRefreshToken()).Returns("refresh-token-123");

        var handler = new LoginCommandHandler(context, hasher.Object, jwt.Object);

        var result = await handler.Handle(new LoginCommand("user@ticketing.com", "Password123!"), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value.AccessToken.Should().Be("access-token-123");
        result.Value.RefreshToken.Should().Be("refresh-token-123");
    }

    [Fact]
    public async Task Login_With_Invalid_Password_Should_Fail()
    {
        await using var context = TestDbContextFactory.Create();
        context.Users.Add(new User
        {
            Email = "user@ticketing.com",
            PasswordHash = "hashed-pwd",
            FirstName = "Test",
            LastName = "User"
        });
        await context.SaveChangesAsync();

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(h => h.Verify(It.IsAny<string>(), It.IsAny<string>())).Returns(false);

        var jwt = new Mock<IJwtProvider>();
        var handler = new LoginCommandHandler(context, hasher.Object, jwt.Object);

        var result = await handler.Handle(new LoginCommand("user@ticketing.com", "Wrong!"), CancellationToken.None);

        result.IsFailure.Should().BeTrue();
    }

    [Fact]
    public async Task RefreshToken_With_Active_Token_Should_Rotate_And_Revoke_Old_Token()
    {
        await using var context = TestDbContextFactory.Create();
        var user = new User
        {
            Email = "rot@ticketing.com",
            PasswordHash = "hash",
            FirstName = "Rot",
            LastName = "User"
        };
        var oldToken = new RefreshToken
        {
            UserId = user.Id,
            User = user,
            Token = "old-refresh-token",
            ExpiresAt = DateTime.UtcNow.AddDays(7)
        };
        context.Users.Add(user);
        context.RefreshTokens.Add(oldToken);
        await context.SaveChangesAsync();

        var jwt = new Mock<IJwtProvider>();
        jwt.Setup(j => j.GenerateToken(It.IsAny<User>())).Returns("new-access-token");
        jwt.Setup(j => j.GenerateRefreshToken()).Returns("new-refresh-token");

        var handler = new RefreshTokenCommandHandler(context, jwt.Object);

        var result = await handler.Handle(new RefreshTokenCommand("old-refresh-token"), CancellationToken.None);

        result.IsSuccess.Should().BeTrue();
        result.Value.AccessToken.Should().Be("new-access-token");
        result.Value.RefreshToken.Should().Be("new-refresh-token");
        oldToken.IsRevoked.Should().BeTrue();
        oldToken.ReplacedByToken.Should().Be("new-refresh-token");
    }

    [Fact]
    public async Task RefreshToken_With_Revoked_Token_Should_Fail()
    {
        await using var context = TestDbContextFactory.Create();
        var user = new User { Email = "rev@ticketing.com", PasswordHash = "hash", FirstName = "Rev", LastName = "User" };
        context.Users.Add(user);
        context.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            User = user,
            Token = "revoked-token",
            ExpiresAt = DateTime.UtcNow.AddDays(7),
            RevokedAt = DateTime.UtcNow.AddMinutes(-1)
        });
        await context.SaveChangesAsync();

        var jwt = new Mock<IJwtProvider>();
        var handler = new RefreshTokenCommandHandler(context, jwt.Object);

        var result = await handler.Handle(new RefreshTokenCommand("revoked-token"), CancellationToken.None);

        result.IsFailure.Should().BeTrue();
    }
}
