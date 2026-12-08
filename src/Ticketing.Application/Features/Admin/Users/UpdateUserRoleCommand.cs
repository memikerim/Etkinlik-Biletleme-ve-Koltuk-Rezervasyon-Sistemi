using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Admin.Users;

public sealed record UpdateUserRoleCommand(
    Guid TargetUserId,
    Guid CurrentAdminId,
    string Role) : IRequest<Result<AdminUserDto>>;

public sealed class UpdateUserRoleCommandHandler
    : IRequestHandler<UpdateUserRoleCommand, Result<AdminUserDto>>
{
    private readonly IAppDbContext _context;

    public UpdateUserRoleCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<AdminUserDto>> Handle(
        UpdateUserRoleCommand request,
        CancellationToken cancellationToken)
    {
        if (!Enum.TryParse<UserRole>(request.Role, ignoreCase: true, out var parsedRole))
        {
            return Result.Failure<AdminUserDto>(
                Error.Validation("User.InvalidRole", "Geçersiz rol. Geçerli roller: Customer, Organizer, Admin."));
        }

        var user = await _context.Users
            .SingleOrDefaultAsync(u => u.Id == request.TargetUserId, cancellationToken);

        if (user is null)
        {
            return Result.Failure<AdminUserDto>(
                Error.NotFound("User.NotFound", "Kullanıcı bulunamadı."));
        }

        if (user.Id == request.CurrentAdminId && parsedRole != UserRole.Admin)
        {
            return Result.Failure<AdminUserDto>(
                Error.Validation("User.CannotDemoteSelf", "Kendi Admin yetkinizi kaldıramazsınız."));
        }

        user.Role = parsedRole;
        await _context.SaveChangesAsync(cancellationToken);

        return Result<AdminUserDto>.Success(new AdminUserDto(
            user.Id,
            user.Email,
            user.FirstName,
            user.LastName,
            user.Role.ToString()));
    }
}

