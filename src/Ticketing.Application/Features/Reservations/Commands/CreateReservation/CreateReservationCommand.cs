using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reservations.Commands.CreateReservation;

public sealed record CreateReservationCommand(
    Guid UserId,
    Guid SessionId,
    List<Guid> SeatIds) : IRequest<Result<ReservationResponse>>;

public sealed class CreateReservationCommandValidator : AbstractValidator<CreateReservationCommand>
{
    public CreateReservationCommandValidator()
    {
        RuleFor(x => x.UserId)
            .NotEmpty().WithMessage("Kullanıcı kimliği zorunludur.");

        RuleFor(x => x.SessionId)
            .NotEmpty().WithMessage("Seans kimliği zorunludur.");

        RuleFor(x => x.SeatIds)
            .NotEmpty().WithMessage("En az bir koltuk seçmelisiniz.")
            .Must(ids => ids is not null && ids.Distinct().Count() <= 6)
            .WithMessage("Tek seferde en fazla 6 koltuk rezerve edebilirsiniz.");

        RuleForEach(x => x.SeatIds)
            .NotEmpty().WithMessage("Geçersiz koltuk kimliği gönderildi.");
    }
}

public sealed class CreateReservationCommandHandler
    : IRequestHandler<CreateReservationCommand, Result<ReservationResponse>>
{
    private readonly IAppDbContext _context;
    private readonly IDistributedLockService _lockService;

    public CreateReservationCommandHandler(
        IAppDbContext context,
        IDistributedLockService lockService)
    {
        _context = context;
        _lockService = lockService;
    }

    public async Task<Result<ReservationResponse>> Handle(
        CreateReservationCommand request,
        CancellationToken cancellationToken)
    {
        var distinctSeatIds = request.SeatIds.Distinct().OrderBy(id => id).ToList();

        var session = await _context.EventSessions
            .Include(s => s.Event)
            .Include(s => s.Hall)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId && s.Status == SessionStatus.Published, cancellationToken);

        if (session is null)
            return Result.Failure<ReservationResponse>(
                Error.NotFound("Session.NotFound", "Yayında olan böyle bir seans bulunamadı."));

        var seats = await _context.Seats
            .Where(s => s.Hall.Id == session.Hall.Id && distinctSeatIds.Contains(s.Id))
            .ToListAsync(cancellationToken);

        if (seats.Count != distinctSeatIds.Count)
            return Result.Failure<ReservationResponse>(
                Error.Validation("Seat.InvalidHall", "Seçilen koltuklardan biri veya birkaçı bu salona ait değil."));

        if (seats.Any(s => !s.IsActive))
            return Result.Failure<ReservationResponse>(
                Error.Validation("Seat.Inactive", "Seçilen koltuklardan biri veya birkaçı şu an satışa kapalı (pasif)."));

        var acquiredLocks = new List<(string Key, string Token)>();
        try
        {
            foreach (var seatId in distinctSeatIds)
            {
                var lockKey = $"lock:session:{session.Id}:seat:{seatId}";
                var lockToken = await _lockService.AcquireLockAsync(lockKey, TimeSpan.FromSeconds(15), cancellationToken);

                if (lockToken is null)
                    return Result.Failure<ReservationResponse>(
                        Error.Conflict("Seat.Locked", "Seçtiğiniz koltuklardan biri şu an başka bir kullanıcı tarafından işlem görüyor. Lütfen tekrar deneyin."));

                acquiredLocks.Add((lockKey, lockToken));
            }

            var now = DateTime.UtcNow;

            var alreadyTakenSeatIds = await _context.ReservationItems
                .Where(ri =>
                    distinctSeatIds.Contains(ri.SeatId) &&
                    ri.Reservation.SessionId == session.Id &&
                    (ri.Reservation.Status == ReservationStatus.Confirmed ||
                     (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
                .Select(ri => ri.SeatId)
                .ToListAsync(cancellationToken);

            if (alreadyTakenSeatIds.Count > 0)
                return Result.Failure<ReservationResponse>(
                    Error.Conflict("Seat.AlreadyTaken", "Seçtiğiniz koltuklardan biri veya birkaçı zaten rezerve edilmiş veya satılmış."));

            var reservation = new Reservation
            {
                UserId = request.UserId,
                SessionId = session.Id,
                Status = ReservationStatus.Pending,
                ExpiresAt = now.AddMinutes(10)
            };

            foreach (var seat in seats)
            {
                reservation.Items.Add(new ReservationItem
                {
                    SeatId = seat.Id,
                    Price = CalculateSeatPrice(session.BasePrice, seat.Category)
                });
            }

            _context.Reservations.Add(reservation);
            await _context.SaveChangesAsync(cancellationToken);

            var responseItems = reservation.Items.Select(item =>
            {
                var seat = seats.First(s => s.Id == item.SeatId);
                return new ReservationItemDto(
                    seat.Id,
                    seat.RowNumber,
                    seat.SeatNumber,
                    seat.Category.ToString(),
                    item.Price);
            }).OrderBy(i => i.RowNumber).ThenBy(i => i.SeatNumber).ToList();

            var response = new ReservationResponse(
                reservation.Id,
                session.Id,
                session.Event.Title,
                session.StartTime,
                reservation.Status.ToString(),
                reservation.ExpiresAt,
                responseItems.Sum(i => i.Price),
                responseItems);

            return Result.Success(response);
        }
        finally
        {
            foreach (var (key, token) in acquiredLocks)
            {
                await _lockService.ReleaseLockAsync(key, token, cancellationToken);
            }
        }
    }

    private static decimal CalculateSeatPrice(decimal basePrice, SeatCategory category) => category switch
    {
        SeatCategory.Vip => basePrice * 1.5m,
        SeatCategory.Balcony => basePrice * 0.8m,
        _ => basePrice
    };
}

