using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.TicketTypes.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.TicketTypes.Commands.UpdateTicketType;

public sealed record UpdateTicketTypeCommand(
    Guid SessionId,
    Guid TicketTypeId,
    Guid UserId,
    bool IsAdmin,
    string Name,
    SeatCategory SeatCategory,
    decimal Price,
    int Quota,
    DateTime SaleStart,
    DateTime SaleEnd,
    bool IsActive) : IRequest<Result<TicketTypeDto>>;

public sealed class UpdateTicketTypeCommandValidator : AbstractValidator<UpdateTicketTypeCommand>
{
    public UpdateTicketTypeCommandValidator()
    {
        RuleFor(x => x.SessionId).NotEmpty();
        RuleFor(x => x.TicketTypeId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().WithMessage("Bilet türü adı zorunludur.").MaximumLength(150);
        RuleFor(x => x.SeatCategory).IsInEnum();
        RuleFor(x => x.Price).GreaterThanOrEqualTo(0);
        RuleFor(x => x.Quota).GreaterThan(0);
        RuleFor(x => x.SaleEnd)
            .GreaterThan(x => x.SaleStart).WithMessage("Satış bitiş tarihi satış başlangıç tarihinden sonra olmalıdır.");
    }
}

public sealed class UpdateTicketTypeCommandHandler
    : IRequestHandler<UpdateTicketTypeCommand, Result<TicketTypeDto>>
{
    private readonly IAppDbContext _context;

    public UpdateTicketTypeCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<TicketTypeDto>> Handle(
        UpdateTicketTypeCommand request,
        CancellationToken cancellationToken)
    {
        var session = await _context.EventSessions
            .Include(s => s.Event)
            .Include(s => s.Hall)
                .ThenInclude(h => h.Seats)
            .Include(s => s.TicketTypes)
            .SingleOrDefaultAsync(s => s.Id == request.SessionId, cancellationToken);

        if (session is null)
            return Result.Failure<TicketTypeDto>(Error.NotFound("Session.NotFound", "Seans bulunamadı."));

        if (!request.IsAdmin && session.Event.OrganizerId != request.UserId)
            return Result.Failure<TicketTypeDto>(
                Error.Unauthorized("TicketType.Forbidden", "Bu bilet türünü güncelleme yetkiniz yok."));

        var ticketType = session.TicketTypes.SingleOrDefault(t => t.Id == request.TicketTypeId);
        if (ticketType is null)
            return Result.Failure<TicketTypeDto>(Error.NotFound("TicketType.NotFound", "Bilet türü bulunamadı."));

        var saleStartUtc = request.SaleStart.Kind == DateTimeKind.Utc
            ? request.SaleStart
            : request.SaleStart.ToUniversalTime();
        var saleEndUtc = request.SaleEnd.Kind == DateTimeKind.Utc
            ? request.SaleEnd
            : request.SaleEnd.ToUniversalTime();

        if (saleEndUtc > session.StartTime)
            return Result.Failure<TicketTypeDto>(
                Error.Validation("TicketType.SaleEndAfterSession", "Satış bitiş tarihi seans başlangıç saatinden sonra olamaz."));

        var normalizedName = request.Name.Trim();
        if (session.TicketTypes.Any(t => t.Id != ticketType.Id && t.Name.Equals(normalizedName, StringComparison.OrdinalIgnoreCase)))
            return Result.Failure<TicketTypeDto>(
                Error.Conflict("TicketType.AlreadyExists", "Bu seansta aynı isimde başka bir bilet türü zaten mevcut."));

        var now = DateTime.UtcNow;
        var usedCount = await _context.ReservationItems.CountAsync(
            ri => ri.TicketTypeId == ticketType.Id &&
                  (ri.Reservation.Status == ReservationStatus.Confirmed ||
                   (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)),
            cancellationToken);

        if (request.Quota < usedCount)
            return Result.Failure<TicketTypeDto>(
                Error.Validation("TicketType.QuotaBelowUsed", $"Kota mevcut kullanılan bilet sayısının ({usedCount}) altına düşürülemez."));

        if (request.IsActive)
        {
            var activeHallSeatCount = session.Hall.Seats.Count(s => s.IsActive);
            var otherActiveQuota = session.TicketTypes
                .Where(t => t.Id != ticketType.Id && t.IsActive)
                .Sum(t => t.Quota);

            if (otherActiveQuota + request.Quota > activeHallSeatCount)
                return Result.Failure<TicketTypeDto>(
                    Error.Validation(
                        "TicketType.QuotaExceedsHallCapacity",
                        $"Toplam bilet kotası salonun aktif koltuk sayısını ({activeHallSeatCount}) aşamaz."));
        }

        ticketType.Name = normalizedName;
        ticketType.SeatCategory = request.SeatCategory;
        ticketType.Price = request.Price;
        ticketType.Quota = request.Quota;
        ticketType.SaleStart = saleStartUtc;
        ticketType.SaleEnd = saleEndUtc;
        ticketType.IsActive = request.IsActive;

        await _context.SaveChangesAsync(cancellationToken);

        var remaining = Math.Max(0, ticketType.Quota - usedCount);
        var isOnSale = ticketType.IsActive && ticketType.SaleStart <= now && ticketType.SaleEnd >= now && remaining > 0;

        return Result.Success(new TicketTypeDto(
            ticketType.Id,
            ticketType.SessionId,
            ticketType.Name,
            ticketType.SeatCategory.ToString(),
            ticketType.Price,
            ticketType.Quota,
            usedCount,
            remaining,
            ticketType.SaleStart,
            ticketType.SaleEnd,
            ticketType.IsActive,
            isOnSale));
    }
}
