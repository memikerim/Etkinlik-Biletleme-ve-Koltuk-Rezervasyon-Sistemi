using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reservations.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Reservations.Queries.GetMyReservations;

public sealed record GetMyReservationsQuery(Guid UserId) : IRequest<Result<List<ReservationResponse>>>;

public sealed class GetMyReservationsQueryHandler
    : IRequestHandler<GetMyReservationsQuery, Result<List<ReservationResponse>>>
{
    private readonly IAppDbContext _context;

    public GetMyReservationsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<ReservationResponse>>> Handle(
        GetMyReservationsQuery request,
        CancellationToken cancellationToken)
    {
        var reservations = await _context.Reservations
            .AsNoTracking()
            .Include(r => r.Session)
                .ThenInclude(s => s.Event)
            .Include(r => r.Items)
                .ThenInclude(i => i.Seat)
            .Where(r => r.UserId == request.UserId)
            .OrderByDescending(r => r.CreatedAt)
            .ToListAsync(cancellationToken);

        var result = reservations.Select(r => new ReservationResponse(
            r.Id,
            r.SessionId,
            r.Session.Event.Title,
            r.Session.StartTime,
            r.Status.ToString(),
            r.ExpiresAt,
            r.Items.Sum(i => i.Price),
            r.Items.Select(i => new ReservationItemDto(
                i.SeatId,
                i.Seat.RowNumber,
                i.Seat.SeatNumber,
                i.Seat.Category.ToString(),
                i.Price))
            .OrderBy(i => i.RowNumber)
            .ThenBy(i => i.SeatNumber)
            .ToList()
        )).ToList();

        return Result.Success(result);
    }
}
