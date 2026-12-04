using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.TicketTypes.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.TicketTypes.Commands.CreateTicketType;

public sealed record CreateTicketTypeCommand(
    Guid SessionId,
    Guid UserId,
    bool IsAdmin,
    string Name,
    SeatCategory SeatCategory,
    decimal Price,
    int Quota,
    DateTime SaleStart,
    DateTime SaleEnd) : IRequest<Result<TicketTypeDto>>;

public sealed class CreateTicketTypeCommandValidator : AbstractValidator<CreateTicketTypeCommand>
{
    public CreateTicketTypeCommandValidator()
    {
        RuleFor(x => x.SessionId).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().WithMessage("Bilet türü adı zorunludur.").MaximumLength(150);
        RuleFor(x => x.SeatCategory).IsInEnum().WithMessage("Geçersiz koltuk kategorisi.");
        RuleFor(x => x.Price).GreaterThanOrEqualTo(0).WithMessage("Fiyat 0'dan küçük olamaz.");
        RuleFor(x => x.Quota).GreaterThan(0).WithMessage("Kota 0'dan büyük olmalıdır.");
        RuleFor(x => x.SaleEnd)
            .GreaterThan(x => x.SaleStart).WithMessage("Satış bitiş tarihi satış başlangıç tarihinden sonra olmalıdır.");
    }
}

public sealed class CreateTicketTypeCommandHandler
    : IRequestHandler<CreateTicketTypeCommand, Result<TicketTypeDto>>
{
    private readonly IAppDbContext _context;

    public CreateTicketTypeCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<TicketTypeDto>> Handle(
        CreateTicketTypeCommand request,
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
                Error.Unauthorized("TicketType.Forbidden", "Bu seans için bilet türü tanımlama yetkiniz yok."));

        if (session.Status == SessionStatus.Cancelled || session.Status == SessionStatus.Completed)
            return Result.Failure<TicketTypeDto>(
                Error.Validation("Session.Closed", "İptal edilmiş veya tamamlanmış seansa bilet türü eklenemez."));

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
        if (session.TicketTypes.Any(t => t.Name.Equals(normalizedName, StringComparison.OrdinalIgnoreCase)))
            return Result.Failure<TicketTypeDto>(
                Error.Conflict("TicketType.AlreadyExists", "Bu seansta aynı isimde bir bilet türü zaten tanımlı."));

        var activeHallSeatCount = session.Hall.Seats.Count(s => s.IsActive);
        var currentActiveQuota = session.TicketTypes.Where(t => t.IsActive).Sum(t => t.Quota);
        if (currentActiveQuota + request.Quota > activeHallSeatCount)
            return Result.Failure<TicketTypeDto>(
                Error.Validation(
                    "TicketType.QuotaExceedsHallCapacity",
                    $"Toplam bilet kotası salonun aktif koltuk sayısını ({activeHallSeatCount}) aşamaz. Mevcut kota: {currentActiveQuota}."));

        var ticketType = new TicketType
        {
            SessionId = session.Id,
            Name = normalizedName,
            SeatCategory = request.SeatCategory,
            Price = request.Price,
            Quota = request.Quota,
            SaleStart = saleStartUtc,
            SaleEnd = saleEndUtc,
            IsActive = true
        };

        _context.TicketTypes.Add(ticketType);
        await _context.SaveChangesAsync(cancellationToken);

        var now = DateTime.UtcNow;
        var isOnSale = ticketType.IsActive && ticketType.SaleStart <= now && ticketType.SaleEnd >= now;

        return Result.Success(new TicketTypeDto(
            ticketType.Id,
            ticketType.SessionId,
            ticketType.Name,
            ticketType.SeatCategory.ToString(),
            ticketType.Price,
            ticketType.Quota,
            0,
            ticketType.Quota,
            ticketType.SaleStart,
            ticketType.SaleEnd,
            ticketType.IsActive,
            isOnSale));
    }
}
