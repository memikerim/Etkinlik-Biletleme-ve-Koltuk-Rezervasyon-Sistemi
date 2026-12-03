using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Venues.Commands.UpdateVenue;

public sealed record UpdateVenueCommand(Guid VenueId, string Name, string City, string Address) : IRequest<Result<VenueDto>>;

public sealed class UpdateVenueCommandValidator : AbstractValidator<UpdateVenueCommand>
{
    public UpdateVenueCommandValidator()
    {
        RuleFor(x => x.VenueId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().WithMessage("Mekân adı zorunludur.").MaximumLength(200);
        RuleFor(x => x.City).NotEmpty().WithMessage("Şehir bilgisi zorunludur.").MaximumLength(100);
        RuleFor(x => x.Address).NotEmpty().WithMessage("Adres bilgisi zorunludur.").MaximumLength(500);
    }
}

public sealed class UpdateVenueCommandHandler : IRequestHandler<UpdateVenueCommand, Result<VenueDto>>
{
    private readonly IAppDbContext _context;

    public UpdateVenueCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<VenueDto>> Handle(UpdateVenueCommand request, CancellationToken cancellationToken)
    {
        var venue = await _context.Venues
            .Include(v => v.Halls)
            .SingleOrDefaultAsync(v => v.Id == request.VenueId, cancellationToken);

        if (venue is null)
            return Result.Failure<VenueDto>(Error.NotFound("Venue.NotFound", "Mekân bulunamadı."));

        var duplicate = await _context.Venues.AnyAsync(
            v => v.Id != request.VenueId &&
                 v.Name.ToLower() == request.Name.Trim().ToLower() &&
                 v.City.ToLower() == request.City.Trim().ToLower(),
            cancellationToken);

        if (duplicate)
            return Result.Failure<VenueDto>(
                Error.Conflict("Venue.AlreadyExists", "Bu şehirde aynı isimde başka bir mekân zaten mevcut."));

        venue.Name = request.Name.Trim();
        venue.City = request.City.Trim();
        venue.Address = request.Address.Trim();

        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new VenueDto(venue.Id, venue.Name, venue.City, venue.Address, venue.Halls.Count));
    }
}
