using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Ticketing.Application.Abstractions;
using Ticketing.Application.Features.Payments.Commands.CompletePayment;
using Ticketing.Application.Features.Payments.Commands.ConfirmPayment;
using Ticketing.Application.Features.Payments.Commands.CreatePayment;
using Ticketing.Application.Features.Payments.Commands.FailPayment;
using Ticketing.Application.Features.Payments.Commands.RefundPayment;
using Ticketing.Application.Features.Payments.Dtos;
using Ticketing.Application.Features.Payments.Queries.GetPaymentById;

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

    [HttpPost]
        [EnableRateLimiting("payment-policy")]
    public async Task<ActionResult<PaymentDetailDto>> CreatePayment(
        [FromBody] CreatePaymentRequest request,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var hasCardInput =
            request.CardHolderName is not null ||
            request.CardNumber is not null ||
            request.Expiry is not null ||
            request.Cvc is not null;

        var card = hasCardInput
            ? new PaymentCardDetails(request.CardHolderName, request.CardNumber, request.Expiry, request.Cvc)
            : null;

        var command = new CreatePaymentCommand(userId.Value, request.ReservationId, request.Provider, idempotencyKey, card);
        var result = await _sender.Send(command, cancellationToken);

        return result.IsSuccess
            ? CreatedAtAction(nameof(GetPaymentById), new { id = result.Value.PaymentId }, result.Value)
            : HandleFailure(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<PaymentDetailDto>> GetPaymentById(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new GetPaymentByIdQuery(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("{id:guid}/complete")]
        [EnableRateLimiting("payment-policy")]
    public async Task<ActionResult<PaymentDetailDto>> CompletePayment(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new CompletePaymentCommand(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("{id:guid}/fail")]
    public async Task<ActionResult<PaymentDetailDto>> FailPayment(
        Guid id,
        [FromBody] FailPaymentRequest? request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new FailPaymentCommand(id, userId.Value, IsAdmin(), request?.Reason), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
    }

    [HttpPost("{id:guid}/refund")]
    public async Task<ActionResult<PaymentDetailDto>> RefundPayment(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null)
            return Unauthorized();

        var result = await _sender.Send(new RefundPaymentCommand(id, userId.Value, IsAdmin()), cancellationToken);
        return result.IsSuccess ? Ok(result.Value) : HandleFailure(result);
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

