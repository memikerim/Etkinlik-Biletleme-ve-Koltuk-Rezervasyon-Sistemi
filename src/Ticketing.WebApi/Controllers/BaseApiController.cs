using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Ticketing.Domain.Common;

namespace Ticketing.WebApi.Controllers;

[ApiController]
public abstract class BaseApiController : ControllerBase
{
    protected Guid? GetCurrentUserId()
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(rawId, out var id) ? id : null;
    }

    protected bool IsAdmin() => User.IsInRole("Admin");

    protected ActionResult HandleFailure(Result result)
    {
        if (result.IsSuccess)
            throw new InvalidOperationException("Başarılı sonuç hata olarak işlenemez.");

        var (statusCode, title) = result.Error.Type switch
        {
            ErrorType.Validation => (StatusCodes.Status400BadRequest, "Geçersiz İstek"),
            ErrorType.Unauthorized => (StatusCodes.Status401Unauthorized, "Yetkisiz Erişim"),
            ErrorType.NotFound => (StatusCodes.Status404NotFound, "Kayıt Bulunamadı"),
            ErrorType.Conflict => (StatusCodes.Status409Conflict, "Çakışma"),
            _ => (StatusCodes.Status500InternalServerError, "İşlem Hatası")
        };

        var problemDetails = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Type = "https://datatracker.ietf.org/doc/html/rfc7807",
            Detail = result.Error.Description,
            Instance = HttpContext.Request.Path
        };
        problemDetails.Extensions["errorCode"] = result.Error.Code;

        return new ObjectResult(problemDetails) { StatusCode = statusCode };
    }
}
