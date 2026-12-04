using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reviews.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reviews.Queries.GetEventReviews;

public sealed record GetEventReviewsQuery(Guid EventId) : IRequest<Result<EventReviewsResponse>>;

public sealed class GetEventReviewsQueryHandler
    : IRequestHandler<GetEventReviewsQuery, Result<EventReviewsResponse>>
{
    private readonly IAppDbContext _context;

    public GetEventReviewsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<EventReviewsResponse>> Handle(
        GetEventReviewsQuery request,
        CancellationToken cancellationToken)
    {
        var eventExists = await _context.Events.AnyAsync(e => e.Id == request.EventId, cancellationToken);
        if (!eventExists)
            return Result.Failure<EventReviewsResponse>(Error.NotFound("Event.NotFound", "Etkinlik bulunamadı."));

        var reviews = await _context.Reviews
            .AsNoTracking()
            .Where(r => r.EventId == request.EventId)
            .OrderByDescending(r => r.CreatedAt)
            .Select(r => new ReviewDto(
                r.Id,
                r.EventId,
                r.UserId,
                r.User.FirstName + " " + r.User.LastName,
                r.Rating,
                r.Comment,
                r.CreatedAt,
                r.UpdatedAt))
            .ToListAsync(cancellationToken);

        var avg = reviews.Count == 0 ? 0 : Math.Round(reviews.Average(r => r.Rating), 2);
        return Result.Success(new EventReviewsResponse(request.EventId, avg, reviews.Count, reviews));
    }
}
