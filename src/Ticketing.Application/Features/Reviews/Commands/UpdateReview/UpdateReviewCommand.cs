using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reviews.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reviews.Commands.UpdateReview;

public sealed record UpdateReviewCommand(
    Guid ReviewId,
    Guid UserId,
    int Rating,
    string Comment) : IRequest<Result<ReviewDto>>;

public sealed class UpdateReviewCommandValidator : AbstractValidator<UpdateReviewCommand>
{
    public UpdateReviewCommandValidator()
    {
        RuleFor(x => x.ReviewId).NotEmpty();
        RuleFor(x => x.UserId).NotEmpty();
        RuleFor(x => x.Rating)
            .InclusiveBetween(1, 5).WithMessage("Puan 1 ile 5 arasında olmalıdır.");
        RuleFor(x => x.Comment)
            .NotEmpty().WithMessage("Yorum metni zorunludur.")
            .MaximumLength(1500);
    }
}

public sealed class UpdateReviewCommandHandler
    : IRequestHandler<UpdateReviewCommand, Result<ReviewDto>>
{
    private readonly IAppDbContext _context;

    public UpdateReviewCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<ReviewDto>> Handle(
        UpdateReviewCommand request,
        CancellationToken cancellationToken)
    {
        var review = await _context.Reviews
            .Include(r => r.User)
            .SingleOrDefaultAsync(r => r.Id == request.ReviewId, cancellationToken);

        if (review is null)
            return Result.Failure<ReviewDto>(Error.NotFound("Review.NotFound", "Yorum bulunamadı."));

        if (review.UserId != request.UserId)
            return Result.Failure<ReviewDto>(
                Error.Unauthorized("Review.Forbidden", "Yalnızca kendi yorumunuzu düzenleyebilirsiniz."));

        review.Rating = request.Rating;
        review.Comment = request.Comment.Trim();

        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new ReviewDto(
            review.Id,
            review.EventId,
            review.UserId,
            $"{review.User.FirstName} {review.User.LastName}",
            review.Rating,
            review.Comment,
            review.CreatedAt,
            review.UpdatedAt));
    }
}
