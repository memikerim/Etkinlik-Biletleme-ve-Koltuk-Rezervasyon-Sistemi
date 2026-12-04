using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Events.Queries.GetEventCities;

public sealed record GetEventCitiesQuery : IRequest<Result<List<string>>>;

public sealed class GetEventCitiesQueryHandler
    : IRequestHandler<GetEventCitiesQuery, Result<List<string>>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public GetEventCitiesQueryHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<List<string>>> Handle(
        GetEventCitiesQuery request,
        CancellationToken cancellationToken)
    {
        var cached = await _cache.GetAsync<List<string>>(CacheKeys.EventCities, cancellationToken);
        if (cached is not null)
            return Result.Success(cached);

        var cities = await _context.Venues
            .AsNoTracking()
            .Select(v => v.City)
            .Distinct()
            .OrderBy(c => c)
            .ToListAsync(cancellationToken);

        await _cache.SetAsync(CacheKeys.EventCities, cities, TimeSpan.FromMinutes(15), cancellationToken);
        return Result.Success(cities);
    }
}
