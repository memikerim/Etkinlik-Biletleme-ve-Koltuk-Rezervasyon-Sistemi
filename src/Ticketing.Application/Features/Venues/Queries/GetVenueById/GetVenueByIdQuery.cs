using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Venues.Queries.GetVenueById;

public sealed record GetVenueByIdQuery(Guid VenueId) : IRequest<Result<VenueDetailDto>>;

public sealed class GetVenueByIdQueryHandler : IRequestHandler<GetVenueByIdQuery, Result<VenueDetailDto>>
{
    private readonly IAppDbContext _context;

    public GetVenueByIdQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<VenueDetailDto>> Handle(GetVenueByIdQuery request, CancellationToken cancellationToken)
    {
        var venue = await _context.Venues
            .AsNoTracking()
            .Where(v => v.Id == request.VenueId)
            .Select(v => new VenueDetailDto(
                v.Id,
                v.Name,
                v.City,
                v.Address,
                v.Halls
                    .OrderBy(h => h.Name)
                    .Select(h => new HallDto(h.Id, h.VenueId, h.Name, h.TotalCapacity, h.Seats.Count))
                    .ToList()))
            .SingleOrDefaultAsync(cancellationToken);

        return venue is not null
            ? Result.Success(venue)
            : Result.Failure<VenueDetailDto>(Error.NotFound("Venue.NotFound", "Mekân bulunamadı."));
    }
}
