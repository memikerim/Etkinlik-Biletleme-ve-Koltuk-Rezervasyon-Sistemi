using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Tickets.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Tickets.Queries.GetMyTickets;

public sealed record GetMyTicketsQuery(Guid UserId) : IRequest<Result<List<MyTicketDto>>>;

public sealed class GetMyTicketsQueryHandler
    : IRequestHandler<GetMyTicketsQuery, Result<List<MyTicketDto>>>
{
    private readonly IAppDbContext _context;

    public GetMyTicketsQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<MyTicketDto>>> Handle(
        GetMyTicketsQuery request,
        CancellationToken cancellationToken)
    {
        var tickets = await _context.Tickets
            .AsNoTracking()
            .Include(t => t.Seat)
            .Include(t => t.Session)
                .ThenInclude(s => s.Event)
            .Include(t => t.Session)
                .ThenInclude(s => s.Hall)
                    .ThenInclude(h => h.Venue)
            .Where(t => t.UserId == request.UserId)
            .OrderByDescending(t => t.IssuedAt)
            .Select(t => new MyTicketDto(
                t.Id,
                t.TicketCode,
                t.Session.Event.Title,
                t.Session.Hall.Venue.Name,
                t.Session.Hall.Name,
                t.Session.StartTime,
                t.Seat.RowNumber,
                t.Seat.SeatNumber,
                t.FinalPrice,
                t.Status.ToString(),
                t.IssuedAt,
                t.PaymentId,
                t.QrCode ?? string.Empty))
            .ToListAsync(cancellationToken);

        return Result.Success(tickets);
    }
}
