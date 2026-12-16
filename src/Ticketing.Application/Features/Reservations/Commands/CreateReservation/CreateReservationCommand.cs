using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Application.Features.TicketTypes;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reservations.Commands.CreateReservation;

public sealed record CreateReservationCommand(
    Guid UserId,
    Guid SessionId,
    List<Guid> SeatIds,
    string? IdempotencyKey = null) : IRequest<Result<ReservationResponse>>;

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

        RuleFor(x => x.IdempotencyKey)
            .MaximumLength(100).WithMessage("Idempotency-Key en fazla 100 karakter olabilir.")
            .When(x => !string.IsNullOrWhiteSpace(x.IdempotencyKey));
    }
}

public sealed class CreateReservationCommandHandler
    : IRequestHandler<CreateReservationCommand, Result<ReservationResponse>>
{
    private const int MaxSeatsPerUserPerSession = 6;
    private readonly IAppDbContext _context;
    private readonly IDistributedLockService _lockService;
    private readonly ISeatRealtimeNotifier _realtimeNotifier;

    public CreateReservationCommandHandler(
        IAppDbContext context,
        IDistributedLockService lockService, ISeatRealtimeNotifier realtimeNotifier)
    {
        _context = context;
        _lockService = lockService;
        _realtimeNotifier = realtimeNotifier;
    }

    public async Task<Result<ReservationResponse>> Handle(
        CreateReservationCommand request,
        CancellationToken cancellationToken)
    {
        var normalizedKey = string.IsNullOrWhiteSpace(request.IdempotencyKey)
            ? null
            : request.IdempotencyKey.Trim();

        if (normalizedKey is not null)
        {
            var existing = await _context.Reservations
                .AsNoTracking()
                .Include(r => r.Session)
                    .ThenInclude(s => s.Event)
                .Include(r => r.Items)
                    .ThenInclude(i => i.Seat)
                .SingleOrDefaultAsync(
                    r => r.UserId == request.UserId && r.IdempotencyKey == normalizedKey,
                    cancellationToken);

            if (existing is not null)
            {
                var existingItems = existing.Items
                    .Select(i => new ReservationItemDto(
                        i.SeatId,
                        i.Seat.RowNumber,
                        i.Seat.SeatNumber,
                        i.Seat.Category.ToString(),
                        i.Price))
                    .OrderBy(i => i.RowNumber)
                    .ThenBy(i => i.SeatNumber)
                    .ToList();

                return Result.Success(new ReservationResponse(
                    existing.Id,
                    existing.SessionId,
                    existing.Session.Event.Title,
                    existing.Session.StartTime,
                    existing.Status.ToString(),
                    existing.ExpiresAt,
                    existingItems.Sum(i => i.Price),
                    existingItems));
            }
        }

        var distinctSeatIds = request.SeatIds.Distinct().OrderBy(id => id).ToList();

        var session = await _context.EventSessions
            .Include(s => s.Event)
            .Include(s => s.Hall)
            .Include(s => s.TicketTypes)
            .FirstOrDefaultAsync(s => s.Id == request.SessionId && s.Status == SessionStatus.Published && s.Event.Status == EventStatus.Published, cancellationToken);

        if (session is null)
            return Result.Failure<ReservationResponse>(
                Error.NotFound("Session.NotFound", "Yayında olan böyle bir seans bulunamadı."));

        var now = DateTime.UtcNow;
        if (session.StartTime <= now)
            return Result.Failure<ReservationResponse>(
                Error.Validation("Session.AlreadyStarted", "Başlamış veya geçmiş bir seans için rezervasyon yapılamaz."));

        var pendingSeatCount = await _context.ReservationItems
            .AsNoTracking()
            .CountAsync(
                ri => ri.Reservation.UserId == request.UserId &&
                      ri.Reservation.SessionId == session.Id &&
                      ri.Reservation.Status == ReservationStatus.Pending &&
                      ri.Reservation.ExpiresAt > now,
                cancellationToken);

        var activeTicketCount = await _context.Tickets
            .AsNoTracking()
            .CountAsync(
                t => t.UserId == request.UserId &&
                     t.SessionId == session.Id &&
                     (t.Status == TicketStatus.Active || t.Status == TicketStatus.Used),
                cancellationToken);

        var userActiveSeatCount = pendingSeatCount + activeTicketCount;

        if (userActiveSeatCount + distinctSeatIds.Count > MaxSeatsPerUserPerSession)
            return Result.Failure<ReservationResponse>(
                Error.Validation(
                    "Reservation.MaxSeatLimitExceeded",
                    $"Bir kullanıcı aynı seans için en fazla {MaxSeatsPerUserPerSession} koltuk alabilir. Mevcut aktif koltuk sayınız: {userActiveSeatCount}."));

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

            now = DateTime.UtcNow;

            var activeSessionItems = await _context.ReservationItems
                .AsNoTracking()
                .Where(ri =>
                    ri.Reservation.SessionId == session.Id &&
                    (ri.Reservation.Status == ReservationStatus.Confirmed ||
                     (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
                .Select(ri => new { ri.SeatId, ri.TicketTypeId })
                .ToListAsync(cancellationToken);

            var takenSet = activeSessionItems.Select(x => x.SeatId).ToHashSet();
            if (distinctSeatIds.Any(id => takenSet.Contains(id)))
                return Result.Failure<ReservationResponse>(
                    Error.Conflict("Seat.AlreadyTaken", "Seçtiğiniz koltuklardan biri veya birkaçı zaten rezerve edilmiş veya satılmış."));

            var usedCountsByTicketType = activeSessionItems
                .Where(x => x.TicketTypeId.HasValue)
                .GroupBy(x => x.TicketTypeId!.Value)
                .ToDictionary(g => g.Key, g => g.Count());

            var sessionTicketTypes = session.TicketTypes.ToList();

            var reservation = new Reservation
            {
                UserId = request.UserId,
                SessionId = session.Id,
                Status = ReservationStatus.Pending,
                ExpiresAt = now.AddMinutes(10),
                IdempotencyKey = normalizedKey,
                ExtensionCount = 0
            };

            foreach (var seat in seats)
            {
                var pricing = TicketPricingHelper.ResolveForSeat(
                    session.BasePrice,
                    seat.Category,
                    sessionTicketTypes,
                    usedCountsByTicketType,
                    now);

                if (!pricing.IsAvailableForSale)
                    return Result.Failure<ReservationResponse>(
                        Error.Conflict("TicketType.Unavailable", pricing.UnavailableReason ?? "Seçilen koltuk şu an satışa uygun değil."));

                if (pricing.TicketTypeId.HasValue)
                {
                    usedCountsByTicketType[pricing.TicketTypeId.Value] =
                        usedCountsByTicketType.GetValueOrDefault(pricing.TicketTypeId.Value, 0) + 1;
                }

                reservation.Items.Add(new ReservationItem
                {
                    SeatId = seat.Id,
                    TicketTypeId = pricing.TicketTypeId,
                    Price = pricing.Price
                });
            }

            _context.Reservations.Add(reservation);
            _context.OutboxMessages.Add(OutboxMessage.Create("ReservationCreated", new
            {
                ReservationId = reservation.Id,
                UserId = request.UserId,
                SessionId = session.Id,
                EventTitle = session.Event.Title,
                SeatCount = seats.Count,
                ExpiresAt = reservation.ExpiresAt
            }));
            await _context.SaveChangesAsync(cancellationToken);

            await _realtimeNotifier.NotifySeatsLockedAsync(
                session.Id,
                distinctSeatIds,
                reservation.ExpiresAt,
                cancellationToken);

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
}


