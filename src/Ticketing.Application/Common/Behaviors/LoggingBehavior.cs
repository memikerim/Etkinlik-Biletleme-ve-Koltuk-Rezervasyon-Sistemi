using System.Diagnostics;
using MediatR;
using Microsoft.Extensions.Logging;
using Ticketing.Domain.Common;

namespace Ticketing.Application.Common.Behaviors;

public sealed class LoggingBehavior<TRequest, TResponse> : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private readonly ILogger<LoggingBehavior<TRequest, TResponse>> _logger;

    public LoggingBehavior(ILogger<LoggingBehavior<TRequest, TResponse>> logger)
    {
        _logger = logger;
    }

    public async Task<TResponse> Handle(
        TRequest request,
        RequestHandlerDelegate<TResponse> next,
        CancellationToken cancellationToken)
    {
        var requestName = typeof(TRequest).Name;
        var sw = Stopwatch.StartNew();

        try
        {
            var response = await next();
            sw.Stop();

            if (response is Result result)
            {
                if (result.IsFailure)
                {
                    _logger.LogWarning(
                        "İşlem başarısız -> {RequestName} | Kod: {ErrorCode} | Mesaj: {ErrorMessage} | Süre: {ElapsedMs} ms",
                        requestName,
                        result.Error.Code,
                        result.Error.Description,
                        sw.ElapsedMilliseconds);
                }
                else
                {
                    _logger.LogInformation(
                        "İşlem tamamlandı -> {RequestName} | Süre: {ElapsedMs} ms",
                        requestName,
                        sw.ElapsedMilliseconds);
                }
            }
            else
            {
                _logger.LogInformation(
                    "İşlem tamamlandı -> {RequestName} | Süre: {ElapsedMs} ms",
                    requestName,
                    sw.ElapsedMilliseconds);
            }

            return response;
        }
        catch (Exception ex)
        {
            sw.Stop();
            _logger.LogError(
                ex,
                "İşlem sırasında beklenmeyen hata -> {RequestName} | Süre: {ElapsedMs} ms",
                requestName,
                sw.ElapsedMilliseconds);
            throw;
        }
    }
}

