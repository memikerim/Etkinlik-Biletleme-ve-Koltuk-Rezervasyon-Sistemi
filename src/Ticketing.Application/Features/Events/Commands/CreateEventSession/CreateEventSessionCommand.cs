using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Commands.CreateEventSession;

public sealed record CreateEventSessionCommand(
    Guid EventId,
    Guid UserId,
    bool IsAdmin,
    Guid HallId,
    DateTime StartTime,
    DateTime EndTime,
    decimal BasePrice) : IRequest<Result<EventSessionDto>>;

public sealed class CreateEventSessionCommandValidator : AbstractValidator<CreateEventSessionCommand>
{
    public CreateEventSessionCommandValidator()
    {
        RuleFor(x => x.EventId).NotEmpty();
        RuleFor(x => x.HallId).NotEmpty().WithMessage("Salon seçimi zorunludur.");
        RuleFor(x => x.StartTime)
            .GreaterThan(DateTime.UtcNow).WithMessage("Oturum başlangıç tarihi gelecekte olmalıdır.");
        RuleFor(x => x.EndTime)
            .GreaterThan(x => x.StartTime).WithMessage("Oturum bitiş tarihi başlangıç tarihinden sonra olmalıdır.");
        RuleFor(x => x.BasePrice)
            .GreaterThanOrEqualTo(0).WithMessage("Taban fiyat 0'dan küçük olamaz.");
    }
}

public sealed class CreateEventSessionCommandHandler
    : IRequestHandler<CreateEventSessionCommand, Result<EventSessionDto>>
{
    private readonly IAppDbContext _context;

    public CreateEventSessionCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<EventSessionDto>> Handle(
        CreateEventSessionCommand request,
        CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (ev is null)
            return Result.Failure<EventSessionDto>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        if (!request.IsAdmin && ev.OrganizerId != request.UserId)
            return Result.Failure<EventSessionDto>(Error.Unauthorized("Event.Forbidden", "Bu etkinliğe oturum ekleme yetkiniz yok."));

        if (ev.Status == EventStatus.Cancelled || ev.Status == EventStatus.Completed)
            return Result.Failure<EventSessionDto>(Error.Validation("Event.Closed", "İptal edilmiş veya tamamlanmış etkinliğe oturum eklenemez."));

        var hall = await _context.Halls
            .Include(h => h.Venue)
            .Include(h => h.Seats)
            .SingleOrDefaultAsync(h => h.Id == request.HallId, cancellationToken);

        if (hall is null)
            return Result.Failure<EventSessionDto>(Error.NotFound("Hall.NotFound", "Salon bulunamadı."));

        if (!hall.Seats.Any(s => s.IsActive))
            return Result.Failure<EventSessionDto>(Error.Validation("Hall.NoActiveSeats", "Aktif koltuğu bulunmayan bir salona oturum tanımlanamaz."));

        var startUtc = request.StartTime.Kind == DateTimeKind.Utc
            ? request.StartTime
            : request.StartTime.ToUniversalTime();
        var endUtc = request.EndTime.Kind == DateTimeKind.Utc
            ? request.EndTime
            : request.EndTime.ToUniversalTime();

        var hasConflict = await _context.EventSessions.AnyAsync(
            s => s.HallId == hall.Id &&
                 s.Status != SessionStatus.Cancelled &&
                 s.StartTime < endUtc &&
                 s.EndTime > startUtc,
            cancellationToken);

        if (hasConflict)
            return Result.Failure<EventSessionDto>(
                Error.Conflict("Session.HallTimeConflict", "Seçilen salonda bu zaman aralığıyla çakışan başka bir oturum bulunuyor."));

        var session = new EventSession
        {
            EventId = ev.Id,
            HallId = hall.Id,
            StartTime = startUtc,
            EndTime = endUtc,
            BasePrice = request.BasePrice,
            Status = ev.Status == EventStatus.Published ? SessionStatus.Published : SessionStatus.Draft
        };

        _context.EventSessions.Add(session);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new EventSessionDto(
            session.Id,
            ev.Id,
            ev.Title,
            ev.Category,
            ev.DurationMinutes,
            hall.Venue.Name,
            hall.Venue.City,
            hall.Name,
            session.StartTime,
            session.EndTime,
            session.BasePrice));
    }
}
