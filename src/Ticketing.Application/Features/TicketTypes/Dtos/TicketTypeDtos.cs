using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.TicketTypes.Dtos;

public record TicketTypeDto(
    Guid Id,
    Guid SessionId,
    string Name,
    string SeatCategory,
    decimal Price,
    int Quota,
    int UsedCount,
    int RemainingQuota,
    DateTime SaleStart,
    DateTime SaleEnd,
    bool IsActive,
    bool IsOnSaleNow);

public record CreateTicketTypeRequest(
    string Name,
    SeatCategory SeatCategory,
    decimal Price,
    int Quota,
    DateTime SaleStart,
    DateTime SaleEnd);

public record UpdateTicketTypeRequest(
    string Name,
    SeatCategory SeatCategory,
    decimal Price,
    int Quota,
    DateTime SaleStart,
    DateTime SaleEnd,
    bool IsActive);
