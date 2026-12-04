using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reviews.Commands.DeleteReview;

public sealed record DeleteReviewCommand(
    Guid ReviewId,
    Guid UserId,
    bool IsAdmin) : IRequest<Result>;

public sealed class DeleteReviewCommandHandler : IRequestHandler<DeleteReviewCommand, Result>
{
    private readonly IAppDbContext _context;

    public DeleteReviewCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result> Handle(DeleteReviewCommand request, CancellationToken cancellationToken)
    {
        var review = await _context.Reviews
            .SingleOrDefaultAsync(r => r.Id == request.ReviewId, cancellationToken);

        if (review is null)
            return Result.Failure(Error.NotFound("Review.NotFound", "Yorum bulunamadı."));

        if (!request.IsAdmin && review.UserId != request.UserId)
            return Result.Failure(
                Error.Unauthorized("Review.Forbidden", "Bu yorumu silme yetkiniz yok."));

        _context.Reviews.Remove(review);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
