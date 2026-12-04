using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Halls.Commands.GenerateSeats;

public sealed record GenerateSeatsCommand(
    Guid HallId,
    List<string> Rows,
    int SeatsPerRow,
    SeatCategory Category) : IRequest<Result<GenerateSeatsResponse>>;

public sealed class GenerateSeatsCommandValidator : AbstractValidator<GenerateSeatsCommand>
{
    public GenerateSeatsCommandValidator()
    {
        RuleFor(x => x.HallId).NotEmpty();

        RuleFor(x => x.Rows)
            .NotEmpty().WithMessage("En az bir sıra adı girilmelidir.");

        RuleForEach(x => x.Rows)
            .NotEmpty().WithMessage("Sıra adı boş olamaz.")
            .MaximumLength(10).WithMessage("Sıra adı en fazla 10 karakter olabilir.");

        RuleFor(x => x.SeatsPerRow)
            .GreaterThan(0).WithMessage("Sıra başına koltuk sayısı 0'dan büyük olmalıdır.")
            .LessThanOrEqualTo(200).WithMessage("Bir sırada en fazla 200 koltuk olabilir.");

        RuleFor(x => x.Category)
            .IsInEnum().WithMessage("Geçersiz koltuk kategorisi.");
    }
}

public sealed class GenerateSeatsCommandHandler : IRequestHandler<GenerateSeatsCommand, Result<GenerateSeatsResponse>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public GenerateSeatsCommandHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<GenerateSeatsResponse>> Handle(GenerateSeatsCommand request, CancellationToken cancellationToken)
    {
        var hall = await _context.Halls
            .Include(h => h.Seats)
            .SingleOrDefaultAsync(h => h.Id == request.HallId, cancellationToken);

        if (hall is null)
            return Result.Failure<GenerateSeatsResponse>(Error.NotFound("Hall.NotFound", "Salon bulunamadı."));

        var normalizedRows = request.Rows
            .Select(r => r.Trim().ToUpperInvariant())
            .Distinct()
            .ToList();

        var existingKeys = hall.Seats
            .Select(s => $"{s.RowNumber}:{s.SeatNumber}")
            .ToHashSet();

        var newSeats = new List<Seat>();
        foreach (var row in normalizedRows)
        {
            for (var num = 1; num <= request.SeatsPerRow; num++)
            {
                if (existingKeys.Contains($"{row}:{num}"))
                    return Result.Failure<GenerateSeatsResponse>(
                        Error.Conflict("Seat.Duplicate", $"Salonda {row}{num} koltuğu zaten tanımlı."));

                newSeats.Add(new Seat
                {
                    HallId = hall.Id,
                    RowNumber = row,
                    SeatNumber = num,
                    Category = request.Category,
                    IsActive = true
                });
            }
        }

        if (hall.Seats.Count + newSeats.Count > hall.TotalCapacity)
            return Result.Failure<GenerateSeatsResponse>(
                Error.Validation(
                    "Hall.CapacityExceeded",
                    $"Salon kapasitesi ({hall.TotalCapacity}) aşılıyor. Mevcut: {hall.Seats.Count}, eklenmek istenen: {newSeats.Count}."));

        _context.Seats.AddRange(newSeats);
        await _context.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync(CacheKeys.HallSeats(hall.Id), cancellationToken);

        var totalSeats = hall.Seats.Count;
        return Result.Success(new GenerateSeatsResponse(
            hall.Id,
            newSeats.Count,
            totalSeats,
            hall.TotalCapacity - totalSeats));
    }
}


