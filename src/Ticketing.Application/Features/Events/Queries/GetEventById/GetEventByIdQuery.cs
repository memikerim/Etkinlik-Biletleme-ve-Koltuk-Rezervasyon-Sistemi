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
    private readonly ICacheService _cache;

    public GetEventByIdQueryHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<EventDetailDto>> Handle(GetEventByIdQuery request, CancellationToken cancellationToken)
    {
        var cacheKey = CacheKeys.EventDetail(request.EventId);
        var cached = await _cache.GetAsync<EventDetailDto>(cacheKey, cancellationToken);
        if (cached is not null)
            return Result.Success(cached);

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

        if (ev is null)
            return Result.Failure<EventDetailDto>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        await _cache.SetAsync(cacheKey, ev, TimeSpan.FromMinutes(5), cancellationToken);
        return Result.Success(ev);
    }
}
