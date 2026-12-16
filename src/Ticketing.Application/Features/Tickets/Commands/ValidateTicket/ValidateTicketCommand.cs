using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Tickets.Dtos;
using Ticketing.Application.Features.Tickets.Queries.VerifyTicketInfo;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Tickets.Commands.ValidateTicket;

public sealed record ValidateTicketCommand(string TicketCode) : IRequest<Result<ValidateTicketResponse>>;

public sealed class ValidateTicketCommandValidator : AbstractValidator<ValidateTicketCommand>
{
    public ValidateTicketCommandValidator()
    {
        RuleFor(x => x.TicketCode)
            .NotEmpty().WithMessage("Bilet kodu veya QR verisi zorunludur.")
            .MaximumLength(500).WithMessage("Geçersiz bilet kodu formatı.");
    }
}

public sealed class ValidateTicketCommandHandler
    : IRequestHandler<ValidateTicketCommand, Result<ValidateTicketResponse>>
{
    private readonly IAppDbContext _context;

    public ValidateTicketCommandHandler(IAppDbContext context)
    {
        _context = context;
    }

    public async Task<Result<ValidateTicketResponse>> Handle(
        ValidateTicketCommand request,
        CancellationToken cancellationToken)
    {
        var code = VerifyTicketInfoQueryHandler.NormalizeCode(request.TicketCode);

        var ticket = await _context.Tickets
            .Include(t => t.Seat)
            .Include(t => t.Session)
                .ThenInclude(s => s.Event)
            .FirstOrDefaultAsync(
                t => t.TicketCode == code || (t.QrCode != null && t.QrCode == code),
                cancellationToken);

        if (ticket is null)
            return Result.Failure<ValidateTicketResponse>(
                Error.NotFound("Ticket.NotFound", "Bilet bulunamadı."));

        if (ticket.Status == TicketStatus.Used)
            return Result.Failure<ValidateTicketResponse>(
                Error.Conflict("Ticket.AlreadyUsed", "Bu bilet daha önce kullanılmış."));

        if (ticket.Status != TicketStatus.Active)
            return Result.Failure<ValidateTicketResponse>(
                Error.Validation("Ticket.InvalidStatus", $"Bilet geçersiz durumda ({ticket.Status})."));

        ticket.Status = TicketStatus.Used;
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new ValidateTicketResponse(
            "Bilet doğrulandı ve giriş onaylandı.",
            ticket.TicketCode,
            ticket.Session.Event.Title,
            $"{ticket.Seat.RowNumber}{ticket.Seat.SeatNumber}",
            ticket.Status.ToString()));
    }
}