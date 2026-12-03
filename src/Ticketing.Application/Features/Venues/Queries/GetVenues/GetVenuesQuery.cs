using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Venues.Queries.GetVenues;

public sealed record GetVenuesQuery(string? City = null) : IRequest<Result<List<VenueDto>>>;

public sealed class GetVenuesQueryHandler : IRequestHandler<GetVenuesQuery, Result<List<VenueDto>>>
{
    private readonly IAppDbContext _context;

    public GetVenuesQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<VenueDto>>> Handle(GetVenuesQuery request, CancellationToken cancellationToken)
    {
        var query = _context.Venues.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(request.City))
        {
            var city = request.City.Trim().ToLower();
            query = query.Where(v => v.City.ToLower() == city);
        }

        var venues = await query
            .OrderBy(v => v.City)
            .ThenBy(v => v.Name)
            .Select(v => new VenueDto(
                v.Id,
                v.Name,
                v.City,
                v.Address,
                v.Halls.Count))
            .ToListAsync(cancellationToken);

        return Result.Success(venues);
    }
}
