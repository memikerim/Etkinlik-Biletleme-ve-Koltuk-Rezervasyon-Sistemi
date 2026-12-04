using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reviews.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reviews.Commands.CreateReview;

public sealed record CreateReviewCommand(
    Guid EventId,
    Guid UserId,
    int Rating,
    string Comment) : IRequest<Result<ReviewDto>>;

public sealed class CreateReviewCommandValidator : AbstractValidator<CreateReviewCommand>
{
    public CreateReviewCommandValidator()
    {
        RuleFor(x => x.EventId).NotEmpty();
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.Rating)
            .InclusiveBetween(1, 5).WithMessage("Puan 1 ile 5 arasında olmalıdır.");
        RuleFor(x => x.Comment)
            .NotEmpty().WithMessage("Yorum metni zorunludur.")
            .MaximumLength(1500).WithMessage("Yorum en fazla 1500 karakter olabilir.");
    }
}

public sealed class CreateReviewCommandHandler
    : IRequestHandler<CreateReviewCommand, Result<ReviewDto>>
{
    private readonly IAppDbContext _context;

    public CreateReviewCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<ReviewDto>> Handle(
        CreateReviewCommand request,
        CancellationToken cancellationToken)
    {
        var ev = await _context.Events
            .AsNoTracking()
            .SingleOrDefaultAsync(e => e.Id == request.EventId, cancellationToken);

        if (ev is null)
            return Result.Failure<ReviewDto>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        var alreadyReviewed = await _context.Reviews.AnyAsync(
            r => r.EventId == request.EventId && r.UserId == request.UserId,
            cancellationToken);

        if (alreadyReviewed)
            return Result.Failure<ReviewDto>(
                Error.Conflict("Review.AlreadyExists", "Bu etkinlik için zaten bir yorum yaptınız."));

        var userTickets = await _context.Tickets
            .AsNoTracking()
            .Include(t => t.Session)
            .Where(t =>
                t.UserId == request.UserId &&
                t.Session.EventId == request.EventId &&
                (t.Status == TicketStatus.Active || t.Status == TicketStatus.Used))
            .ToListAsync(cancellationToken);

        if (userTickets.Count == 0)
            return Result.Failure<ReviewDto>(
                Error.Unauthorized("Review.TicketRequired", "Yalnızca bu etkinliğe geçerli bilet almış kullanıcılar yorum yapabilir."));

        var now = DateTime.UtcNow;
        var isCompleted = ev.Status == EventStatus.Completed ||
                          userTickets.Any(t => t.Session.Status == SessionStatus.Completed || t.Session.EndTime <= now);

        if (!isCompleted)
            return Result.Failure<ReviewDto>(
                Error.Validation("Review.EventNotCompleted", "Etkinlik tamamlanmadan yorum yapılamaz."));

        var user = await _context.Users
            .AsNoTracking()
            .SingleAsync(u => u.Id == request.UserId, cancellationToken);

        var review = new Review
        {
            EventId = request.EventId,
            UserId = request.UserId,
            Rating = request.Rating,
            Comment = request.Comment.Trim()
        };

        _context.Reviews.Add(review);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new ReviewDto(
            review.Id,
            review.EventId,
            review.UserId,
            $"{user.FirstName} {user.LastName}",
            review.Rating,
            review.Comment,
            review.CreatedAt,
            review.UpdatedAt));
    }
}
