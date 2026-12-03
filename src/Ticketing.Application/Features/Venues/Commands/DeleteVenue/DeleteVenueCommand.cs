using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Venues.Commands.DeleteVenue;

public sealed record DeleteVenueCommand(Guid VenueId) : IRequest<Result>;

public sealed class DeleteVenueCommandHandler : IRequestHandler<DeleteVenueCommand, Result>
{
    private readonly IAppDbContext _context;

    public DeleteVenueCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(DeleteVenueCommand request, CancellationToken cancellationToken)
    {
        var venue = await _context.Venues
            .Include(v => v.Halls)
                .ThenInclude(h => h.EventSessions)
            .SingleOrDefaultAsync(v => v.Id == request.VenueId, cancellationToken);

        if (venue is null)
            return Result.Failure(Error.NotFound("Venue.NotFound", "Mekân bulunamadı."));

        if (venue.Halls.Any(h => h.EventSessions.Any()))
            return Result.Failure(
                Error.Conflict("Venue.HasSessions", "Salonlarında tanımlı etkinlik seansı bulunan bir mekân silinemez."));

        _context.Venues.Remove(venue);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
