using Ticketing.Domain.Enums;

namespace Ticketing.Application.Features.Venues.Dtos;

public record HallDto(
    Guid Id,
    Guid VenueId,
    string Name,
    int TotalCapacity,
    int CurrentSeatCount);

public record VenueDto(
    Guid Id,
    string Name,
    string City,
    string Address,
    int HallCount);

public record VenueDetailDto(
    Guid Id,
    string Name,
    string City,
    string Address,
    List<HallDto> Halls);

public record HallSeatDto(
    Guid Id,
    string RowNumber,
    int SeatNumber,
    string Category,
    bool IsActive);

public record GenerateSeatsResponse(
    Guid HallId,
    int GeneratedCount,
    int TotalSeatsInHall,
    int RemainingCapacity);

public record CreateVenueRequest(string Name, string City, string Address);
public record UpdateVenueRequest(string Name, string City, string Address);
public record CreateHallRequest(string Name, int TotalCapacity);
public record UpdateHallRequest(string Name, int TotalCapacity);
public record GenerateSeatsRequest(List<string> Rows, int SeatsPerRow, SeatCategory Category = SeatCategory.Standard);
public record UpdateSeatStatusRequest(bool IsActive);
