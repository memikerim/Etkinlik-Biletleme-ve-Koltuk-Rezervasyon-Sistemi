using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Auth.Commands.RevokeToken;

public sealed record RevokeTokenCommand(Guid UserId, string RefreshToken) : IRequest<Result>;

public sealed class RevokeTokenCommandValidator : AbstractValidator<RevokeTokenCommand>
{
    public RevokeTokenCommandValidator()
    {
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.RefreshToken)
            .NotEmpty().WithMessage("İptal edilecek refresh token zorunludur.");
    }
}

public sealed class RevokeTokenCommandHandler : IRequestHandler<RevokeTokenCommand, Result>
{
    private readonly IAppDbContext _context;

    public RevokeTokenCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(RevokeTokenCommand request, CancellationToken cancellationToken)
    {
        var token = await _context.RefreshTokens
            .SingleOrDefaultAsync(rt => rt.Token == request.RefreshToken && rt.UserId == request.UserId, cancellationToken);

        if (token is null)
            return Result.Failure(Error.NotFound("Auth.RefreshTokenNotFound", "Refresh token bulunamadı."));

        if (token.IsRevoked)
            return Result.Failure(Error.Conflict("Auth.RefreshTokenAlreadyRevoked", "Bu token zaten iptal edilmiş."));

        token.RevokedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
