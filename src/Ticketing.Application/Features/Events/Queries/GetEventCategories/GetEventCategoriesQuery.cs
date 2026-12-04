using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Events.Queries.GetEventCategories;

public sealed record GetEventCategoriesQuery : IRequest<Result<List<string>>>;

public sealed class GetEventCategoriesQueryHandler
    : IRequestHandler<GetEventCategoriesQuery, Result<List<string>>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public GetEventCategoriesQueryHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<List<string>>> Handle(
        GetEventCategoriesQuery request,
        CancellationToken cancellationToken)
    {
        var cached = await _cache.GetAsync<List<string>>(CacheKeys.EventCategories, cancellationToken);
        if (cached is not null)
            return Result.Success(cached);

        var categories = await _context.Events
            .AsNoTracking()
            .Select(e => e.Category)
            .Distinct()
            .OrderBy(c => c)
            .ToListAsync(cancellationToken);

        await _cache.SetAsync(CacheKeys.EventCategories, categories, TimeSpan.FromMinutes(15), cancellationToken);
        return Result.Success(categories);
    }
}
