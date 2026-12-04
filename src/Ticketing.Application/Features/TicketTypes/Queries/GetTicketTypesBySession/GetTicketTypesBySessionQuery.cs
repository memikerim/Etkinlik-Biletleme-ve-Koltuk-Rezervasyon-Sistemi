using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.TicketTypes.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.TicketTypes.Queries.GetTicketTypesBySession;

public sealed record GetTicketTypesBySessionQuery(Guid SessionId) : IRequest<Result<List<TicketTypeDto>>>;

public sealed class GetTicketTypesBySessionQueryHandler
    : IRequestHandler<GetTicketTypesBySessionQuery, Result<List<TicketTypeDto>>>
{
    private readonly IAppDbContext _context;

    public GetTicketTypesBySessionQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<TicketTypeDto>>> Handle(
        GetTicketTypesBySessionQuery request,
        CancellationToken cancellationToken)
    {
        var sessionExists = await _context.EventSessions.AnyAsync(s => s.Id == request.SessionId, cancellationToken);
        if (!sessionExists)
            return Result.Failure<List<TicketTypeDto>>(Error.NotFound("Session.NotFound", "Seans bulunamadı."));

        var now = DateTime.UtcNow;

        var ticketTypes = await _context.TicketTypes
            .AsNoTracking()
            .Where(tt => tt.SessionId == request.SessionId)
            .OrderBy(tt => tt.SeatCategory)
            .ThenBy(tt => tt.Price)
            .ToListAsync(cancellationToken);

        var usedCounts = await _context.ReservationItems
            .AsNoTracking()
            .Where(ri =>
                ri.TicketTypeId != null &&
                ri.Reservation.SessionId == request.SessionId &&
                (ri.Reservation.Status == ReservationStatus.Confirmed ||
                 (ri.Reservation.Status == ReservationStatus.Pending && ri.Reservation.ExpiresAt > now)))
            .GroupBy(ri => ri.TicketTypeId!.Value)
            .Select(g => new { TicketTypeId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.TicketTypeId, x => x.Count, cancellationToken);

        var result = ticketTypes.Select(tt =>
        {
            var used = usedCounts.GetValueOrDefault(tt.Id, 0);
            var remaining = Math.Max(0, tt.Quota - used);
            var isOnSale = tt.IsActive && tt.SaleStart <= now && tt.SaleEnd >= now && remaining > 0;

            return new TicketTypeDto(
                tt.Id,
                tt.SessionId,
                tt.Name,
                tt.SeatCategory.ToString(),
                tt.Price,
                tt.Quota,
                used,
                remaining,
                tt.SaleStart,
                tt.SaleEnd,
                tt.IsActive,
                isOnSale);
        }).ToList();

        return Result.Success(result);
    }
}
