using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;

namespace Ticketing.Application.Features.Venues.Commands.CreateVenue;

public sealed record CreateVenueCommand(string Name, string City, string Address) : IRequest<Result<VenueDto>>;

public sealed class CreateVenueCommandValidator : AbstractValidator<CreateVenueCommand>
{
    public CreateVenueCommandValidator()
    {
        RuleFor(x => x.Name).NotEmpty().WithMessage("Mekân adı zorunludur.").MaximumLength(200);
        RuleFor(x => x.City).NotEmpty().WithMessage("Şehir bilgisi zorunludur.").MaximumLength(100);
        RuleFor(x => x.Address).NotEmpty().WithMessage("Adres bilgisi zorunludur.").MaximumLength(500);
    }
}

public sealed class CreateVenueCommandHandler : IRequestHandler<CreateVenueCommand, Result<VenueDto>>
{
    private readonly IAppDbContext _context;

    public CreateVenueCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<VenueDto>> Handle(CreateVenueCommand request, CancellationToken cancellationToken)
    {
        var exists = await _context.Venues.AnyAsync(
            v => v.Name.ToLower() == request.Name.Trim().ToLower() &&
                 v.City.ToLower() == request.City.Trim().ToLower(),
            cancellationToken);

        if (exists)
            return Result.Failure<VenueDto>(
                Error.Conflict("Venue.AlreadyExists", "Bu şehirde aynı isimde bir mekân zaten mevcut."));

        var venue = new Venue
        {
            Name = request.Name.Trim(),
            City = request.City.Trim(),
            Address = request.Address.Trim()
        };

        _context.Venues.Add(venue);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new VenueDto(venue.Id, venue.Name, venue.City, venue.Address, 0));
    }
}
