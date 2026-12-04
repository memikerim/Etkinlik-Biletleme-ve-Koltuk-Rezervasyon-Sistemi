using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Venues.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Halls.Queries.GetHallSeats;

public sealed record GetHallSeatsQuery(Guid HallId) : IRequest<Result<List<HallSeatDto>>>;

public sealed class GetHallSeatsQueryHandler : IRequestHandler<GetHallSeatsQuery, Result<List<HallSeatDto>>>
{
    private readonly IAppDbContext _context;
    private readonly ICacheService _cache;

    public GetHallSeatsQueryHandler(IAppDbContext context, ICacheService cache)
    {
        _context = context;
        _cache = cache;
    }

    public async Task<Result<List<HallSeatDto>>> Handle(GetHallSeatsQuery request, CancellationToken cancellationToken)
    {
        var cacheKey = CacheKeys.HallSeats(request.HallId);
        var cached = await _cache.GetAsync<List<HallSeatDto>>(cacheKey, cancellationToken);
        if (cached is not null)
            return Result.Success(cached);

        var hallExists = await _context.Halls.AnyAsync(h => h.Id == request.HallId, cancellationToken);
        if (!hallExists)
            return Result.Failure<List<HallSeatDto>>(Error.NotFound("Hall.NotFound", "Salon bulunamadı."));

        var seats = await _context.Seats
            .AsNoTracking()
            .Where(s => s.HallId == request.HallId)
            .OrderBy(s => s.RowNumber)
            .ThenBy(s => s.SeatNumber)
            .Select(s => new HallSeatDto(
                s.Id,
                s.RowNumber,
                s.SeatNumber,
                s.Category.ToString(),
                s.IsActive))
            .ToListAsync(cancellationToken);

        await _cache.SetAsync(cacheKey, seats, TimeSpan.FromMinutes(10), cancellationToken);
        return Result.Success(seats);
    }
}
