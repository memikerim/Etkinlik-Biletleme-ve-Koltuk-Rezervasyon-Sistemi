using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Halls.Commands.UpdateHall;

public sealed record UpdateHallCommand(Guid HallId, string Name, int TotalCapacity) : IRequest<Result<HallDto>>;

public sealed class UpdateHallCommandValidator : AbstractValidator<UpdateHallCommand>
{
    public UpdateHallCommandValidator()
    {
        RuleFor(x => x.HallId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().WithMessage("Salon adı zorunludur.").MaximumLength(150);
        RuleFor(x => x.TotalCapacity)
            .GreaterThan(0).WithMessage("Salon kapasitesi 0'dan büyük olmalıdır.")
            .LessThanOrEqualTo(100000);
    }
}

public sealed class UpdateHallCommandHandler : IRequestHandler<UpdateHallCommand, Result<HallDto>>
{
    private readonly IAppDbContext _context;

    public UpdateHallCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<HallDto>> Handle(UpdateHallCommand request, CancellationToken cancellationToken)
    {
        var hall = await _context.Halls
            .Include(h => h.Seats)
            .SingleOrDefaultAsync(h => h.Id == request.HallId, cancellationToken);

        if (hall is null)
            return Result.Failure<HallDto>(Error.NotFound("Hall.NotFound", "Salon bulunamadı."));

        if (request.TotalCapacity < hall.Seats.Count)
            return Result.Failure<HallDto>(
                Error.Validation("Hall.CapacityBelowSeatCount", $"Salon kapasitesi mevcut koltuk sayısının ({hall.Seats.Count}) altına düşürülemez."));

        var duplicate = await _context.Halls.AnyAsync(
            h => h.VenueId == hall.VenueId &&
                 h.Id != hall.Id &&
                 h.Name.ToLower() == request.Name.Trim().ToLower(),
            cancellationToken);

        if (duplicate)
            return Result.Failure<HallDto>(
                Error.Conflict("Hall.AlreadyExists", "Bu mekânda aynı isimde başka bir salon zaten mevcut."));

        hall.Name = request.Name.Trim();
        hall.TotalCapacity = request.TotalCapacity;

        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new HallDto(hall.Id, hall.VenueId, hall.Name, hall.TotalCapacity, hall.Seats.Count));
    }
}
