using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Outbox.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Outbox.Queries.GetOutboxMessages;

public sealed record GetOutboxMessagesQuery(bool OnlyUnprocessed = false, int Limit = 50)
    : IRequest<Result<List<OutboxMessageDto>>>;

public sealed class GetOutboxMessagesQueryHandler
    : IRequestHandler<GetOutboxMessagesQuery, Result<List<OutboxMessageDto>>>
{
    private readonly IAppDbContext _context;

    public GetOutboxMessagesQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<List<OutboxMessageDto>>> Handle(
        GetOutboxMessagesQuery request,
        CancellationToken cancellationToken)
    {
        var query = _context.OutboxMessages.AsNoTracking();

        if (request.OnlyUnprocessed)
            query = query.Where(m => m.ProcessedAt == null);

        var limit = Math.Clamp(request.Limit, 1, 200);

        var items = await query
            .OrderByDescending(m => m.CreatedAt)
            .Take(limit)
            .Select(m => new OutboxMessageDto(
                m.Id,
                m.Type,
                m.Payload,
                m.CorrelationId,
                m.CreatedAt,
                m.ProcessedAt,
                m.RetryCount,
                m.ErrorMessage))
            .ToListAsync(cancellationToken);

        return Result.Success(items);
    }
}

