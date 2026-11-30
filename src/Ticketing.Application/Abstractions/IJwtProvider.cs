using Ticketing.Domain.Entities;

namespace Ticketing.Application.Abstractions;

public interface IJwtProvider
{
    string GenerateToken(User user);
    string GenerateRefreshToken();
}
