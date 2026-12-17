using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Auth.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Auth.Commands.RefreshToken;

public sealed record RefreshTokenCommand(string RefreshToken) : IRequest<Result<AuthResponse>>;

public sealed class RefreshTokenCommandValidator : AbstractValidator<RefreshTokenCommand>
{
    public RefreshTokenCommandValidator()
    {
        RuleFor(x => x.RefreshToken)
            .NotEmpty().WithMessage("Refresh token zorunludur.");
    }
}

public sealed class RefreshTokenCommandHandler : IRequestHandler<RefreshTokenCommand, Result<AuthResponse>>
{
    private readonly IAppDbContext _context;
    private readonly IJwtProvider _jwtProvider;

    public RefreshTokenCommandHandler(IAppDbContext context, IJwtProvider jwtProvider)
    {
        _context = context;
        _jwtProvider = jwtProvider;
    }

    public async Task<Result<AuthResponse>> Handle(RefreshTokenCommand request, CancellationToken cancellationToken)
    {
        var existingToken = await _context.RefreshTokens
            .Include(rt => rt.User)
            .SingleOrDefaultAsync(rt => rt.Token == request.RefreshToken, cancellationToken);

        if (existingToken is null)
            return Result.Failure<AuthResponse>(
                Error.Unauthorized("Auth.InvalidRefreshToken", "Geçersiz refresh token."));

        var now = DateTime.UtcNow;

        if (existingToken.IsRevoked)
        {
            var activeTokens = await _context.RefreshTokens
                .Where(rt => rt.UserId == existingToken.UserId && rt.RevokedAt == null && rt.ExpiresAt > now)
                .ToListAsync(cancellationToken);

            foreach (var token in activeTokens)
                token.RevokedAt = now;

            await _context.SaveChangesAsync(cancellationToken);

            return Result.Failure<AuthResponse>(
                Error.Unauthorized("Auth.RefreshTokenReused", "İptal edilmiş refresh token tekrar kullanıldı. Güvenlik nedeniyle tüm oturumlar kapatıldı."));
        }

        if (existingToken.IsExpired)
            return Result.Failure<AuthResponse>(
                Error.Unauthorized("Auth.RefreshTokenExpired", "Refresh token süresi dolmuş. Lütfen tekrar giriş yapın."));

        var newRefreshTokenValue = _jwtProvider.GenerateRefreshToken();
        existingToken.RevokedAt = now;
        existingToken.ReplacedByToken = newRefreshTokenValue;

        var newRefreshToken = new Domain.Entities.RefreshToken
        {
            UserId = existingToken.UserId,
            Token = newRefreshTokenValue,
            ExpiresAt = now.AddDays(7)
        };

        _context.RefreshTokens.Add(newRefreshToken);
        await _context.SaveChangesAsync(cancellationToken);

        var accessToken = _jwtProvider.GenerateToken(existingToken.User);
        return Result.Success(new AuthResponse(
            accessToken,
            newRefreshToken.Token,
            newRefreshToken.ExpiresAt,
            existingToken.User.Email,
            existingToken.User.Role.ToString(),
            existingToken.User.FirstName,
            existingToken.User.LastName));
    }
}
