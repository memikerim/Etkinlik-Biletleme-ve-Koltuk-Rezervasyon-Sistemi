using Ticketing.Domain.Entities;
using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.TicketTypes;

public sealed record ResolvedSeatPricing(
    decimal Price,
    Guid? TicketTypeId,
    bool IsAvailableForSale,
    string? UnavailableReason = null);

public static class TicketPricingHelper
{
    public static decimal CalculateFallbackPrice(decimal basePrice, SeatCategory category) => category switch
    {
        SeatCategory.Vip => basePrice * 1.5m,
        SeatCategory.Balcony => basePrice * 0.8m,
        _ => basePrice
    };

    public static ResolvedSeatPricing ResolveForSeat(
        decimal basePrice,
        SeatCategory category,
        IReadOnlyCollection<TicketType> sessionTicketTypes,
        IReadOnlyDictionary<Guid, int> usedCountsByTicketType,
        DateTime nowUtc)
    {
        var categoryTypes = sessionTicketTypes
            .Where(t => t.SeatCategory == category)
            .ToList();

        if (categoryTypes.Count == 0)
            return new ResolvedSeatPricing(CalculateFallbackPrice(basePrice, category), null, true);

        var onSaleTypes = categoryTypes
            .Where(t => t.IsActive && t.SaleStart <= nowUtc && t.SaleEnd >= nowUtc)
            .OrderBy(t => t.Price)
            .ToList();

        if (onSaleTypes.Count == 0)
        {
            var fallbackPrice = categoryTypes.Min(t => t.Price);
            return new ResolvedSeatPricing(fallbackPrice, null, false, "Bu koltuk kategorisi şu an satışta değil.");
        }

        foreach (var candidate in onSaleTypes)
        {
            var used = usedCountsByTicketType.GetValueOrDefault(candidate.Id, 0);
            if (used < candidate.Quota)
                return new ResolvedSeatPricing(candidate.Price, candidate.Id, true);
        }

        return new ResolvedSeatPricing(onSaleTypes[0].Price, null, false, "Bu bilet türünün kotası dolmuştur.");
    }
}
