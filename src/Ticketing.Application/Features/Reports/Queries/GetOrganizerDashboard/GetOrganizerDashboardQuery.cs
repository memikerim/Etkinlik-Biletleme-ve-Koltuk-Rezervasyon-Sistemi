using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reports.Queries.GetOrganizerDashboard;

public sealed record GetOrganizerDashboardQuery(Guid UserId, bool IsAdmin)
    : IRequest<Result<OrganizerDashboardDto>>;

public sealed class GetOrganizerDashboardQueryHandler
    : IRequestHandler<GetOrganizerDashboardQuery, Result<OrganizerDashboardDto>>
{
    private readonly IAppDbContext _context;

    public GetOrganizerDashboardQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<OrganizerDashboardDto>> Handle(
        GetOrganizerDashboardQuery request,
        CancellationToken cancellationToken)
    {
        var eventsQuery = _context.Events.AsNoTracking();
        if (!request.IsAdmin)
            eventsQuery = eventsQuery.Where(e => e.OrganizerId == request.UserId);

        var events = await eventsQuery
            .Select(e => new { e.Id, e.Title, e.Category, e.Status })
            .ToListAsync(cancellationToken);

        var eventIds = events.Select(e => e.Id).ToList();

        var tickets = await _context.Tickets
            .AsNoTracking()
            .Where(t => eventIds.Contains(t.Session.EventId))
            .Select(t => new
            {
                t.Session.EventId,
                t.Status,
                t.FinalPrice,
                t.IssuedAt,
                TicketTypeName = t.TicketType != null ? t.TicketType.Name : t.Seat.Category.ToString(),
                SeatCategory = t.Seat.Category.ToString()
            })
            .ToListAsync(cancellationToken);

        var soldTickets = tickets
            .Where(t => t.Status == TicketStatus.Active || t.Status == TicketStatus.Used)
            .ToList();

        var refundedCount = tickets.Count(t => t.Status == TicketStatus.Refunded);
        var totalRevenue = soldTickets.Sum(t => t.FinalPrice);

        var topTicketType = soldTickets
            .GroupBy(t => t.TicketTypeName)
            .OrderByDescending(g => g.Count())
            .Select(g => g.Key)
            .FirstOrDefault();

        var dailySales = soldTickets
            .GroupBy(t => t.IssuedAt.ToString("yyyy-MM-dd"))
            .OrderBy(g => g.Key)
            .Select(g => new DailySalesPointDto(g.Key, g.Count(), g.Sum(x => x.FinalPrice)))
            .ToList();

        var soldByEvent = soldTickets
            .GroupBy(t => t.EventId)
            .ToDictionary(g => g.Key, g => (Count: g.Count(), Revenue: g.Sum(x => x.FinalPrice)));

        var revenueByEvent = events
            .Select(e =>
            {
                var stats = soldByEvent.GetValueOrDefault(e.Id, (Count: 0, Revenue: 0m));
                return new RevenueByEventDto(e.Id, e.Title, e.Category, stats.Count, stats.Revenue);
            })
            .OrderByDescending(x => x.TotalRevenue)
            .ToList();

        var sessions = await _context.EventSessions
            .AsNoTracking()
            .Where(s => eventIds.Contains(s.EventId) && s.Status != SessionStatus.Cancelled)
            .Select(s => new
            {
                Seats = s.Hall.Seats.Where(seat => seat.IsActive).Select(seat => seat.Category.ToString()).ToList()
            })
            .ToListAsync(cancellationToken);

        var totalSeatByCategory = sessions
            .SelectMany(s => s.Seats)
            .GroupBy(c => c)
            .ToDictionary(g => g.Key, g => g.Count());

        var soldSeatByCategory = soldTickets
            .GroupBy(t => t.SeatCategory)
            .ToDictionary(g => g.Key, g => g.Count());

        var categoryOccupancies = totalSeatByCategory.Select(kv =>
        {
            var sold = soldSeatByCategory.GetValueOrDefault(kv.Key, 0);
            var rate = kv.Value == 0 ? 0 : Math.Round(sold * 100.0 / kv.Value, 2);
            return new CategoryOccupancyDto(kv.Key, kv.Value, sold, rate);
        }).OrderBy(c => c.Category).ToList();

        var totalCapacity = totalSeatByCategory.Values.Sum();
        var avgOccupancy = totalCapacity == 0 ? 0 : Math.Round(soldTickets.Count * 100.0 / totalCapacity, 2);

        return Result.Success(new OrganizerDashboardDto(
            TotalEvents: events.Count,
            PublishedEvents: events.Count(e => e.Status == EventStatus.Published),
            TotalTicketsSold: soldTickets.Count,
            TotalRevenue: totalRevenue,
            RefundedTickets: refundedCount,
            AverageOccupancyRate: avgOccupancy,
            TopSellingTicketType: topTicketType,
            DailySales: dailySales,
            RevenueByEvent: revenueByEvent,
            CategoryOccupancies: categoryOccupancies));
    }
}
