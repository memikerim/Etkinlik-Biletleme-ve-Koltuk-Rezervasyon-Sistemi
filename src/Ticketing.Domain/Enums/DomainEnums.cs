namespace Ticketing.Domain.Enums;

public enum UserRole { Customer = 1, Admin = 2, Organizer = 3 }
public enum SeatCategory { Standard = 1, Vip = 2, Balcony = 3 }
public enum EventStatus { Draft = 1, Published = 2, Cancelled = 3, Completed = 4 }
public enum SessionStatus { Draft = 1, Published = 2, Cancelled = 3, Completed = 4 }
public enum ReservationStatus { Pending = 1, Confirmed = 2, Expired = 3, Cancelled = 4, Refunded = 5 }
public enum PaymentStatus { Pending = 1, Success = 2, Failed = 3, Refunded = 4 }
public enum TicketStatus { Active = 1, Used = 2, Cancelled = 3, Refunded = 4 }
