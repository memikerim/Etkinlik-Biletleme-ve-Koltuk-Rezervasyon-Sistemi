using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Admin.Users;

public sealed record AdminUserDto(
    Guid Id,
    string Email,
    string FirstName,
    string LastName,
    string Role);

public sealed record GetAdminUsersQuery(string? Search = null) : IRequest<Result<List<AdminUserDto>>>;

public sealed class GetAdminUsersQueryHandler
    : IRequestHandler<GetAdminUsersQuery, Result<List<AdminUserDto>>>
{
    private readonly IAppDbContext _context;

    public GetAdminUsersQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<AdminUserDto>>> Handle(
        GetAdminUsersQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var term = request.Search.Trim().ToLower();
            query = query.Where(u =>
                u.Email.ToLower().Contains(term) ||
                u.FirstName.ToLower().Contains(term) ||
                u.LastName.ToLower().Contains(term));
        }

        var users = await query
            .OrderBy(u => u.Email)
            .Select(u => new AdminUserDto(
                u.Id,
                u.Email,
                u.FirstName,
                u.LastName,
                u.Role.ToString()))
            .ToListAsync(cancellationToken);

        return Result<List<AdminUserDto>>.Success(users);
    }
}
