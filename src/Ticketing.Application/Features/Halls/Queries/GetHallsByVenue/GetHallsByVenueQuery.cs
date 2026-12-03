using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Halls.Queries.GetHallsByVenue;

public sealed record GetHallsByVenueQuery(Guid VenueId) : IRequest<Result<List<HallDto>>>;

public sealed class GetHallsByVenueQueryHandler : IRequestHandler<GetHallsByVenueQuery, Result<List<HallDto>>>
{
    private readonly IAppDbContext _context;

    public GetHallsByVenueQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<HallDto>>> Handle(GetHallsByVenueQuery request, CancellationToken cancellationToken)
    {
        var venueExists = await _context.Venues.AnyAsync(v => v.Id == request.VenueId, cancellationToken);
        if (!venueExists)
            return Result.Failure<List<HallDto>>(Error.NotFound("Venue.NotFound", "Mekân bulunamadı."));

        var halls = await _context.Halls
            .AsNoTracking()
            .Where(h => h.VenueId == request.VenueId)
            .OrderBy(h => h.Name)
            .Select(h => new HallDto(h.Id, h.VenueId, h.Name, h.TotalCapacity, h.Seats.Count))
            .ToListAsync(cancellationToken);

        return Result.Success(halls);
    }
}
