using MediatR;
using Microsoft.EntityFrameworkCore;
using Ticketing.Application.Abstractions;
using Ticketing.Domain.Common;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Tickets.Queries.VerifyTicketInfo;

public sealed record TicketVerificationInfoDto(
    string TicketCode,
    string EventTitle,
    DateTime SessionStartTime,
    string SeatLabel,
    string Status,
    bool IsValidForEntry,
    string Message);

public sealed record VerifyTicketInfoQuery(string Code) : IRequest<Result<TicketVerificationInfoDto>>;

public sealed class VerifyTicketInfoQueryHandler
    : IRequestHandler<VerifyTicketInfoQuery, Result<TicketVerificationInfoDto>>
{
    private readonly IAppDbContext _context;

    public VerifyTicketInfoQueryHandler(IAppDbContext context)
    {
        _context = context;
    }

    public static string NormalizeCode(string raw)
    {
        var trimmed = raw.Trim();
        var marker = "/tickets/verify/";
        var idx = trimmed.IndexOf(marker, StringComparison.OrdinalIgnoreCase);
        if (idx >= 0)
        {
            var tail = trimmed[(idx + marker.Length)..].Split('?', '#')[0].Trim('/');
            return Uri.UnescapeDataString(tail);
        }
        return trimmed;
    }

    public async Task<Result<TicketVerificationInfoDto>> Handle(
        VerifyTicketInfoQuery request,
        CancellationToken cancellationToken)
    {
        var code = NormalizeCode(request.Code);
        if (string.IsNullOrWhiteSpace(code))
            return Result.Failure<TicketVerificationInfoDto>(
                Error.Validation("Ticket.InvalidCode", "Geçersiz bilet kodu."));

        var ticket = await _context.Tickets
            .AsNoTracking()
            .Include(t => t.Seat)
            .Include(t => t.Session)
                .ThenInclude(s => s.Event)
            .FirstOrDefaultAsync(
                t => t.TicketCode == code || (t.QrCode != null && t.QrCode == code),
                cancellationToken);

        if (ticket is null)
            return Result.Failure<TicketVerificationInfoDto>(
                Error.NotFound("Ticket.NotFound", "Bu koda ait geçerli bir bilet bulunamadı."));

        var isValid = ticket.Status == TicketStatus.Active;
        var message = ticket.Status switch
        {
            TicketStatus.Active => "Bilet geçerli ve kapı girişine uygundur.",
            TicketStatus.Used => "Bu bilet daha önce kullanılmış.",
            _ => $"Bu bilet aktif değil ({ticket.Status})."
        };

        return Result.Success(new TicketVerificationInfoDto(
            ticket.TicketCode,
            ticket.Session.Event.Title,
            ticket.Session.StartTime,
            $"{ticket.Seat.RowNumber}{ticket.Seat.SeatNumber}",
            ticket.Status.ToString(),
            isValid,
            message));
    }
}