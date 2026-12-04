namespace Ticketing.Application.Features.Reviews.Dtos;

public record CreateReviewRequest(int Rating, string Comment);
public record UpdateReviewRequest(int Rating, string Comment);

public record ReviewDto(
    Guid Id,
    Guid EventId,
    Guid UserId,
    string UserFullName,
    int Rating,
    string Comment,
    DateTime CreatedAt,
    DateTime? UpdatedAt);

public record EventReviewsResponse(
    Guid EventId,
    double AverageRating,
    int TotalReviews,
    List<ReviewDto> Reviews);
