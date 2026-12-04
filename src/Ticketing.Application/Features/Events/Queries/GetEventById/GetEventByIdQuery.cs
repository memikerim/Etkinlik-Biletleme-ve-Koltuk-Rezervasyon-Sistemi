using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Events.Queries.GetEventById;

public sealed record GetEventByIdQuery(Guid EventId) : IRequest<Result<EventDetailDto>>;

public sealed class GetEventByIdQueryHandler : IRequestHandler<GetEventByIdQuery, Result<EventDetailDto>>
{
    private readonly IAppDbContext _context;

    public GetEventByIdQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<EventDetailDto>> Handle(GetEventByIdQuery request, CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .AsNoTracking()
            .Where(e => e.Id == request.EventId)
            .Select(e => new EventDetailDto(
                e.Id,
                e.Title,
                e.Description,
                e.Category,
                e.DurationMinutes,
                e.MinimumAge,
                e.PosterUrl,
                e.Status.ToString(),
                e.OrganizerId,
                e.EventSessions
                    .OrderBy(s => s.StartTime)
                    .Select(s => new EventSessionDto(
                        s.Id,
                        e.Id,
                        e.Title,
                        e.Category,
                        e.DurationMinutes,
                        s.Hall.Venue.Name,
                        s.Hall.Venue.City,
                        s.Hall.Name,
                        s.StartTime,
                        s.EndTime,
                        s.BasePrice))
                    .ToList()))
            .SingleOrDefaultAsync(cancellationToken);

        return ev is not null
            ? Result.Success(ev)
            : Result.Failure<EventDetailDto>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));
    }
}
