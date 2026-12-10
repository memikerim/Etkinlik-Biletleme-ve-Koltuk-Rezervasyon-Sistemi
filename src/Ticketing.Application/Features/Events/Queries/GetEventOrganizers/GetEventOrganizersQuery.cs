using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Queries.GetEventOrganizers;

public sealed record EventOrganizerOptionDto(Guid Id, string Name);

public sealed record GetEventOrganizersQuery : IRequest<Result<List<EventOrganizerOptionDto>>>;

public sealed class GetEventOrganizersQueryHandler
    : IRequestHandler<GetEventOrganizersQuery, Result<List<EventOrganizerOptionDto>>>
{
    private readonly IAppDbContext _context;

    public GetEventOrganizersQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<EventOrganizerOptionDto>>> Handle(
        GetEventOrganizersQuery request,
        CancellationToken cancellationToken)
    {
        var organizerIds = await _context.Events
            .AsNoTracking()
            .Where(e => e.OrganizerId.HasValue && e.Status != EventStatus.Cancelled)
            .Select(e => e.OrganizerId!.Value)
            .Distinct()
            .ToListAsync(cancellationToken);

        var organizers = await _context.Users
            .AsNoTracking()
            .Where(u => organizerIds.Contains(u.Id) || u.Role == UserRole.Organizer)
            .OrderBy(u => u.FirstName)
            .ThenBy(u => u.LastName)
            .Select(u => new EventOrganizerOptionDto(u.Id, (u.FirstName + " " + u.LastName).Trim()))
            .ToListAsync(cancellationToken);

        return Result.Success(organizers);
    }
}