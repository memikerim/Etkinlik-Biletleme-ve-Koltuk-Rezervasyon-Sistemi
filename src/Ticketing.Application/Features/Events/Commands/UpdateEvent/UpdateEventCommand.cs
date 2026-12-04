using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Commands.UpdateEvent;

public sealed record UpdateEventCommand(
    Guid EventId,
    Guid UserId,
    bool IsAdmin,
    string Title,
    string Description,
    string Category,
    int DurationMinutes,
    int MinimumAge,
    string? PosterUrl) : IRequest<Result<EventSummaryDto>>;

public sealed class UpdateEventCommandValidator : AbstractValidator<UpdateEventCommand>
{
    public UpdateEventCommandValidator()
    {
        RuleFor(x => x.EventId).NotEmpty();
        RuleFor(x => x.Title).NotEmpty().WithMessage("Etkinlik başlığı zorunludur.").MaximumLength(250);
        RuleFor(x => x.Description).NotEmpty().WithMessage("Etkinlik açıklaması zorunludur.");
        RuleFor(x => x.Category).NotEmpty().WithMessage("Kategori zorunludur.").MaximumLength(100);
        RuleFor(x => x.DurationMinutes).GreaterThan(0).WithMessage("Süre 0'dan büyük olmalıdır.");
        RuleFor(x => x.MinimumAge).InclusiveBetween(0, 99);
        RuleFor(x => x.PosterUrl).MaximumLength(500);
    }
}

public sealed class UpdateEventCommandHandler : IRequestHandler<UpdateEventCommand, Result<EventSummaryDto>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public UpdateEventCommandHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<EventSummaryDto>> Handle(UpdateEventCommand request, CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .Include(e => e.EventSessions)
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (ev is null)
            return Result.Failure<EventSummaryDto>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        if (!request.IsAdmin && ev.OrganizerId != request.UserId)
            return Result.Failure<EventSummaryDto>(Error.Unauthorized("Event.Forbidden", "Yalnızca kendi oluşturduğunuz etkinliği güncelleyebilirsiniz."));

        if (ev.Status == EventStatus.Cancelled || ev.Status == EventStatus.Completed)
            return Result.Failure<EventSummaryDto>(Error.Validation("Event.Locked", "İptal edilmiş veya tamamlanmış etkinlik güncellenemez."));

        if (ev.Status == EventStatus.Published &&
            (ev.Title != request.Title.Trim() || ev.DurationMinutes != request.DurationMinutes))
        {
            return Result.Failure<EventSummaryDto>(
                Error.Conflict("Event.CriticalFieldsLocked", "Yayındaki etkinliğin başlığı ve süresi değiştirilemez; yalnızca açıklama veya afiş güncellenebilir."));
        }

        ev.Title = request.Title.Trim();
        ev.Description = request.Description.Trim();
        ev.Category = request.Category.Trim();
        ev.DurationMinutes = request.DurationMinutes;
        ev.MinimumAge = request.MinimumAge;
        ev.PosterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? null : request.PosterUrl.Trim();

        await _context.SaveChangesAsync(cancellationToken);
        await _cache.RemoveAsync(CacheKeys.EventDetail(ev.Id), cancellationToken);
        await _cache.RemoveAsync(CacheKeys.EventCategories, cancellationToken);
        await _cache.RemoveAsync(CacheKeys.PopularEvents(10), cancellationToken);

        return Result.Success(new EventSummaryDto(
            ev.Id,
            ev.Title,
            ev.Category,
            ev.DurationMinutes,
            ev.MinimumAge,
            ev.PosterUrl,
            ev.Status.ToString(),
            ev.EventSessions.Count));
    }
}

