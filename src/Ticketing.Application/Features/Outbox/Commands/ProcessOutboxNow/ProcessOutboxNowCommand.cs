using MediatR;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Outbox.Dtos;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Features.Outbox.Commands.ProcessOutboxNow;

public sealed record ProcessOutboxNowCommand : IRequest<Result<ProcessOutboxResponse>>;

public sealed class ProcessOutboxNowCommandHandler
    : IRequestHandler<ProcessOutboxNowCommand, Result<ProcessOutboxResponse>>
{
    private readonly IOutboxProcessor _processor;

    public ProcessOutboxNowCommandHandler(IOutboxProcessor processor)
    {
        _processor = processor;
    }

    public async Task<Result<ProcessOutboxResponse>> Handle(
        ProcessOutboxNowCommand request,
        CancellationToken cancellationToken)
    {
        var processed = await _processor.ProcessPendingMessagesAsync(cancellationToken);
        return Result.Success(new ProcessOutboxResponse(processed));
    }
}
