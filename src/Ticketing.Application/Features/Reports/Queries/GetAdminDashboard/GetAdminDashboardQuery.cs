using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Reports.Dtos;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Reports.Queries.GetAdminDashboard;

public sealed record GetAdminDashboardQuery : IRequest<Result<AdminDashboardDto>>;

public sealed class GetAdminDashboardQueryHandler
    : IRequestHandler<GetAdminDashboardQuery, Result<AdminDashboardDto>>
{
    private readonly IAppDbContext _context;

    public GetAdminDashboardQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<AdminDashboardDto>> Handle(
        GetAdminDashboardQuery request,
        CancellationToken cancellationToken)
    {
        var totalUsers = await _context.Users.CountAsync(cancellationToken);
        var totalOrganizers = await _context.Users.CountAsync(u => u.Role == UserRole.Organizer, cancellationToken);
        var totalEvents = await _context.Events.CountAsync(cancellationToken);
        var cancelledEvents = await _context.Events.CountAsync(e => e.Status == EventStatus.Cancelled, cancellationToken);

        var now = DateTime.UtcNow;
        var activeSessions = await _context.EventSessions.CountAsync(
            s => s.Status == SessionStatus.Published && s.StartTime > now,
            cancellationToken);

        var payments = await _context.Payments
            .AsNoTracking()
            .Select(p => new { p.Status, p.Amount })
            .ToListAsync(cancellationToken);

        var totalVolume = payments.Where(p => p.Status == PaymentStatus.Success).Sum(p => p.Amount);
        var failedCount = payments.Count(p => p.Status == PaymentStatus.Failed);
        var failedRate = payments.Count == 0 ? 0 : Math.Round(failedCount * 100.0 / payments.Count, 2);

        var topCitiesRaw = await _context.EventSessions
            .AsNoTracking()
            .GroupBy(s => s.Hall.Venue.City)
            .Select(g => new { Name = g.Key, Count = g.Count() })
            .OrderByDescending(x => x.Count)
            .Take(5)
            .ToListAsync(cancellationToken);

        var topCategoriesRaw = await _context.Events
            .AsNoTracking()
            .GroupBy(e => e.Category)
            .Select(g => new { Name = g.Key, Count = g.Count() })
            .OrderByDescending(x => x.Count)
            .Take(5)
            .ToListAsync(cancellationToken);

        var failedOutboxCount = await _context.OutboxMessages
            .CountAsync(m => m.ProcessedAt == null && m.RetryCount > 0, cancellationToken);

        return Result.Success(new AdminDashboardDto(
            TotalUsers: totalUsers,
            TotalOrganizers: totalOrganizers,
            TotalEvents: totalEvents,
            ActivePublishedSessions: activeSessions,
            TotalTransactionVolume: totalVolume,
            CancelledEvents: cancelledEvents,
            FailedPaymentRate: failedRate,
            TopCities: topCitiesRaw.Select(x => new NamedCountDto(x.Name, x.Count)).ToList(),
            TopCategories: topCategoriesRaw.Select(x => new NamedCountDto(x.Name, x.Count)).ToList(),
            FailedOutboxCount: failedOutboxCount));
    }
}
