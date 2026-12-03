using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;

namespace Ticketing.Application.Features.Halls.Commands.CreateHall;

public sealed record CreateHallCommand(Guid VenueId, string Name, int TotalCapacity) : IRequest<Result<HallDto>>;

public sealed class CreateHallCommandValidator : AbstractValidator<CreateHallCommand>
{
    public CreateHallCommandValidator()
    {
        RuleFor(x => x.VenueId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().WithMessage("Salon adı zorunludur.").MaximumLength(150);
        RuleFor(x => x.TotalCapacity)
            .GreaterThan(0).WithMessage("Salon kapasitesi 0'dan büyük olmalıdır.")
            .LessThanOrEqualTo(100000).WithMessage("Salon kapasitesi 100.000'i aşamaz.");
    }
}

public sealed class CreateHallCommandHandler : IRequestHandler<CreateHallCommand, Result<HallDto>>
{
    private readonly IAppDbContext _context;

    public CreateHallCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<HallDto>> Handle(CreateHallCommand request, CancellationToken cancellationToken)
    {
        var venueExists = await _context.Venues.AnyAsync(v => v.Id == request.VenueId, cancellationToken);
        if (!venueExists)
            return Result.Failure<HallDto>(Error.NotFound("Venue.NotFound", "Mekân bulunamadı."));

        var duplicate = await _context.Halls.AnyAsync(
            h => h.VenueId == request.VenueId && h.Name.ToLower() == request.Name.Trim().ToLower(),
            cancellationToken);

        if (duplicate)
            return Result.Failure<HallDto>(
                Error.Conflict("Hall.AlreadyExists", "Bu mekânda aynı isimde bir salon zaten mevcut."));

        var hall = new Hall
        {
            VenueId = request.VenueId,
            Name = request.Name.Trim(),
            TotalCapacity = request.TotalCapacity
        };

        _context.Halls.Add(hall);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new HallDto(hall.Id, hall.VenueId, hall.Name, hall.TotalCapacity, 0));
    }
}
