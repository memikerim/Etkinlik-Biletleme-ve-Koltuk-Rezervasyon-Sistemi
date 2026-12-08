using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.OpenApi.Any;
using Microsoft.OpenApi.Models;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace Ticketing.WebApi.Swagger;

public sealed class TicketingSwaggerOperationFilter : IOperationFilter
{
    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        var method = context.ApiDescription.HttpMethod?.ToUpperInvariant() ?? "GET";
        var path = (context.ApiDescription.RelativePath ?? string.Empty).ToLowerInvariant();

        EnsureSummary(operation, method, path);
        AddCorrelationHeader(operation);
        AddAuthorizationMetadata(operation, context);
        AddRateLimitMetadata(operation, context);
        AddIdempotencyHeader(operation, method, path);
        AddPaginationDescriptions(operation);
        AddStandardProblemResponses(operation, context, method);
        AddRequestExamples(operation, method, path);
    }

    private static void EnsureSummary(OpenApiOperation operation, string method, string path)
    {
        if (!string.IsNullOrWhiteSpace(operation.Summary))
            return;

        operation.Summary = $"{method} /{path}";
    }

    private static void AddCorrelationHeader(OpenApiOperation operation)
    {
        operation.Parameters ??= new List<OpenApiParameter>();
        if (operation.Parameters.Any(p => p.Name.Equals("X-Correlation-ID", StringComparison.OrdinalIgnoreCase)))
            return;

        operation.Parameters.Add(new OpenApiParameter
        {
            Name = "X-Correlation-ID",
            In = ParameterLocation.Header,
            Required = false,
            Description = "İsteği loglar, OpenTelemetry trace'leri ve Outbox kayıtları boyunca izlemek için opsiyonel korelasyon kimliği. Gönderilmezse sunucu otomatik üretir.",
            Schema = new OpenApiSchema
            {
                Type = "string",
                MaxLength = 64,
                Example = new OpenApiString("req-2026-0001")
            }
        });
    }

    private static void AddAuthorizationMetadata(OpenApiOperation operation, OperationFilterContext context)
    {
        var metadata = context.ApiDescription.ActionDescriptor.EndpointMetadata;
        var allowAnonymous = metadata.OfType<IAllowAnonymous>().Any();
        var authorizeAttrs = metadata.OfType<IAuthorizeData>().ToList();

        if (allowAnonymous || authorizeAttrs.Count == 0)
        {
            AppendDescription(operation, "**Yetkilendirme:** Herkese açık (Anonymous).");
            return;
        }

        var policies = authorizeAttrs
            .Select(a => a.Policy)
            .Where(p => !string.IsNullOrWhiteSpace(p))
            .Distinct()
            .ToList();

        var roles = authorizeAttrs
            .Select(a => a.Roles)
            .Where(r => !string.IsNullOrWhiteSpace(r))
            .Distinct()
            .ToList();

        var authText = policies.Count > 0
            ? $"Bearer JWT zorunlu — Policy: `{string.Join(", ", policies)}`"
            : roles.Count > 0
                ? $"Bearer JWT zorunlu — Rol: `{string.Join(", ", roles)}`"
                : "Bearer JWT zorunlu (Giriş yapmış kullanıcı).";

        AppendDescription(operation, $"**Yetkilendirme:** {authText}");

        var problemSchema = context.SchemaGenerator.GenerateSchema(typeof(ProblemDetails), context.SchemaRepository);
        AddProblemResponseIfMissing(operation, "401", "Kimlik doğrulama başarısız veya eksik/süresi dolmuş JWT.", problemSchema, 401, "Unauthorized", "Geçerli bir Bearer token gereklidir.");
        AddProblemResponseIfMissing(operation, "403", "Bu işlem için yetkiniz (rol/policy/kaynak sahipliği) bulunmuyor.", problemSchema, 403, "Forbidden", "Bu kaynağa erişim yetkiniz yok.");
    }

    private static void AddRateLimitMetadata(OpenApiOperation operation, OperationFilterContext context)
    {
        var rateAttr = context.ApiDescription.ActionDescriptor.EndpointMetadata
            .OfType<EnableRateLimitingAttribute>()
            .FirstOrDefault();

        if (rateAttr is null)
            return;

        AppendDescription(operation, $"**Rate Limit Policy:** `{rateAttr.PolicyName}` (Limit aşımında `429 Too Many Requests` döner).");

        var problemSchema = context.SchemaGenerator.GenerateSchema(typeof(ProblemDetails), context.SchemaRepository);
        AddProblemResponseIfMissing(operation, "429", "İstek limiti aşıldı.", problemSchema, 429, "Too Many Requests", "İstek limiti aşıldı. Lütfen bir süre sonra tekrar deneyin.");
    }

    private static void AddIdempotencyHeader(OpenApiOperation operation, string method, string path)
    {
        if (method != "POST")
            return;

        var needsIdempotency =
            path == "api/v1/reservations" ||
            path == "api/v1/payments" ||
            path.EndsWith("/complete") ||
            path.EndsWith("/refund");

        if (!needsIdempotency)
            return;

        operation.Parameters ??= new List<OpenApiParameter>();
        if (!operation.Parameters.Any(p => p.Name.Equals("Idempotency-Key", StringComparison.OrdinalIgnoreCase)))
        {
            operation.Parameters.Add(new OpenApiParameter
            {
                Name = "Idempotency-Key",
                In = ParameterLocation.Header,
                Required = false,
                Description = "Aynı işlemin ağ tekrarı (retry) nedeniyle birden fazla kez yürütülmesini önlemek için benzersiz anahtar (maks. 100 karakter).",
                Schema = new OpenApiSchema
                {
                    Type = "string",
                    MaxLength = 100,
                    Example = new OpenApiString("idem-9f8e7d6c-1234")
                }
            });
        }

        AppendDescription(operation, "**Idempotency:** Aynı `Idempotency-Key` ile tekrarlanan isteklerde mevcut sonuç güvenle geri döndürülür.");
    }

    private static void AddPaginationDescriptions(OpenApiOperation operation)
    {
        if (operation.Parameters is null)
            return;

        foreach (var param in operation.Parameters)
        {
            switch (param.Name.ToLowerInvariant())
            {
                case "pagenumber":
                    param.Description ??= "Sayfa numarası (1'den başlar, varsayılan: 1).";
                    break;
                case "pagesize":
                    param.Description ??= "Sayfa başına kayıt sayısı (varsayılan: 20, maks: 100).";
                    break;
                case "sortby":
                    param.Description ??= "Sıralama alanı (ör. startDate, title, price).";
                    break;
                case "sortdirection":
                    param.Description ??= "Sıralama yönü: `asc` veya `desc`.";
                    break;
                case "search":
                    param.Description ??= "Başlık/açıklama üzerinde metin arama filtresi.";
                    break;
            }
        }
    }

    private static void AddStandardProblemResponses(OpenApiOperation operation, OperationFilterContext context, string method)
    {
        var problemSchema = context.SchemaGenerator.GenerateSchema(typeof(ProblemDetails), context.SchemaRepository);

        if (method is "POST" or "PUT" or "PATCH")
        {
            AddProblemResponseIfMissing(
                operation,
                "400",
                "Doğrulama (FluentValidation) veya iş kuralı hatası.",
                problemSchema,
                400,
                "Validation Error",
                "Gönderilen alanlar doğrulama kurallarını karşılamıyor.");
        }

        if (operation.Parameters?.Any(p => p.In == ParameterLocation.Path) == true)
        {
            AddProblemResponseIfMissing(
                operation,
                "404",
                "İstenen kaynak bulunamadı.",
                problemSchema,
                404,
                "Not Found",
                "Belirtilen kimliğe sahip kayıt bulunamadı.");
        }

        if (method is "POST" or "PUT" or "PATCH")
        {
            AddProblemResponseIfMissing(
                operation,
                "409",
                "Kaynak çakışması (ör. koltuk kilitli, kayıt zaten mevcut veya geçersiz durum geçişi).",
                problemSchema,
                409,
                "Conflict",
                "İşlem mevcut kaynak durumu ile çakışıyor.");
        }

        AddProblemResponseIfMissing(
            operation,
            "500",
            "Beklenmeyen sunucu hatası (RFC 7807 Problem Details).",
            problemSchema,
            500,
            "Internal Server Error",
            "Beklenmeyen bir hata oluştu. Lütfen X-Correlation-ID ile destek ekibine başvurun.");
    }

    private static void AddRequestExamples(OpenApiOperation operation, string method, string path)
    {
        if (operation.RequestBody?.Content is null || !operation.RequestBody.Content.TryGetValue("application/json", out var mediaType))
            return;

        if (mediaType.Example is not null)
            return;

        if (method == "POST" && path == "api/v1/auth/login")
        {
            mediaType.Example = new OpenApiObject
            {
                ["email"] = new OpenApiString("admin@ticketing.com"),
                ["password"] = new OpenApiString("Admin123!")
            };
        }
        else if (method == "POST" && path == "api/v1/auth/register")
        {
            mediaType.Example = new OpenApiObject
            {
                ["email"] = new OpenApiString("kullanici@ticketing.com"),
                ["password"] = new OpenApiString("Password123!"),
                ["firstName"] = new OpenApiString("Ahmet"),
                ["lastName"] = new OpenApiString("Yılmaz")
            };
        }
        else if (method == "POST" && path == "api/v1/events")
        {
            mediaType.Example = new OpenApiObject
            {
                ["title"] = new OpenApiString("İstanbul Senfoni Gecesi"),
                ["description"] = new OpenApiString("Klasik müzik konseri"),
                ["category"] = new OpenApiString("Konser"),
                ["durationMinutes"] = new OpenApiInteger(120),
                ["minimumAge"] = new OpenApiInteger(12),
                ["posterUrl"] = new OpenApiString("https://cdn.ticketing.com/posters/senfoni.jpg")
            };
        }
        else if (method == "POST" && path == "api/v1/reservations")
        {
            mediaType.Example = new OpenApiObject
            {
                ["sessionId"] = new OpenApiString("00000000-0000-0000-0000-000000000001"),
                ["seatIds"] = new OpenApiArray
                {
                    new OpenApiString("00000000-0000-0000-0000-000000000010")
                }
            };
        }
        else if (method == "POST" && path == "api/v1/payments")
        {
            mediaType.Example = new OpenApiObject
            {
                ["reservationId"] = new OpenApiString("00000000-0000-0000-0000-000000000020"),
                ["provider"] = new OpenApiString("Mock")
            };
        }
    }

    private static void AddProblemResponseIfMissing(
        OpenApiOperation operation,
        string statusCode,
        string description,
        OpenApiSchema problemSchema,
        int status,
        string title,
        string detail)
    {
        if (operation.Responses.ContainsKey(statusCode))
            return;

        operation.Responses[statusCode] = new OpenApiResponse
        {
            Description = description,
            Content = new Dictionary<string, OpenApiMediaType>
            {
                ["application/problem+json"] = new OpenApiMediaType
                {
                    Schema = problemSchema,
                    Example = new OpenApiObject
                    {
                        ["type"] = new OpenApiString($"https://httpstatuses.com/{status}"),
                        ["title"] = new OpenApiString(title),
                        ["status"] = new OpenApiInteger(status),
                        ["detail"] = new OpenApiString(detail)
                    }
                }
            }
        };
    }

    private static void AppendDescription(OpenApiOperation operation, string line)
    {
        operation.Description = string.IsNullOrWhiteSpace(operation.Description)
            ? line
            : $"{operation.Description}\n\n{line}";
    }
}
