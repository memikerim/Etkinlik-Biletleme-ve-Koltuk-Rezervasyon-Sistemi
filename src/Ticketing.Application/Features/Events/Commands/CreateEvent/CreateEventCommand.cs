using FluentValidation;
using MediatR;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Events.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Events.Commands.CreateEvent;

public sealed record CreateEventCommand(
    Guid OrganizerId,
    string Title,
    string Description,
    string Category,
    int DurationMinutes,
    int MinimumAge,
    string? PosterUrl) : IRequest<Result<EventSummaryDto>>;

public sealed class CreateEventCommandValidator : AbstractValidator<CreateEventCommand>
{
    public CreateEventCommandValidator()
    {
        RuleFor(x => x.OrganizerId).NotEmpty();
        RuleFor(x => x.Title).NotEmpty().WithMessage("Etkinlik başlığı zorunludur.").MaximumLength(250);
        RuleFor(x => x.Description).NotEmpty().WithMessage("Etkinlik açıklaması zorunludur.");
        RuleFor(x => x.Category).NotEmpty().WithMessage("Kategori zorunludur.").MaximumLength(100);
        RuleFor(x => x.DurationMinutes).GreaterThan(0).WithMessage("Süre 0'dan büyük olmalıdır.");
        RuleFor(x => x.MinimumAge).InclusiveBetween(0, 99).WithMessage("Yaş sınırı 0 ile 99 arasında olmalıdır.");
        RuleFor(x => x.PosterUrl).MaximumLength(500);
    }
}

public sealed class CreateEventCommandHandler : IRequestHandler<CreateEventCommand, Result<EventSummaryDto>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public CreateEventCommandHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<EventSummaryDto>> Handle(CreateEventCommand request, CancellationToken cancellationToken)
    {
        var ev = new Event
        {
            OrganizerId = request.OrganizerId,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Category = request.Category.Trim(),
            DurationMinutes = request.DurationMinutes,
            MinimumAge = request.MinimumAge,
            PosterUrl = string.IsNullOrWhiteSpace(request.PosterUrl) ? null : request.PosterUrl.Trim(),
            Status = EventStatus.Draft
        };

        _context.Events.Add(ev);
        await _context.SaveChangesAsync(cancellationToken);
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
            0));
    }
}

