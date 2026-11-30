using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Application.Features.Payments.Commands.ConfirmPayment;
using Ticketing.Application.Features.Payments.Dtos;

namespace Ticketing.WebApi.Controllers;

[Route("api/v1/payments")]
[Authorize]
public class PaymentsController : BaseApiController
{
    private readonly ISender _sender;

    public PaymentsController(ISender sender)
    {
        _sender = sender;
    }

    [HttpPost("confirm")]
    public async Task<ActionResult<PaymentConfirmationResponse>> ConfirmPayment(
        [FromBody] ConfirmPaymentRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var command = new ConfirmPaymentCommand(userId.Value, request.ReservationId, request.SimulateFailure);
        var result = await _sender.Send(command, cancellationToken);

        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }
}

