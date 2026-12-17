export type UserRole = 'Customer' | 'Organizer' | 'Admin';

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
}

export interface PagedResult<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

// Auth
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  email: string;
  role: UserRole;
  firstName?: string;
  lastName?: string;
}

export interface UserProfileDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  createdAt: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface ForgotPasswordResponse {
  message: string;
  devResetToken?: string | null;
  expiresAt?: string | null;
}

// Events & Sessions
export interface EventSummaryDto {
  id: string;
  title: string;
  category: string;
  durationMinutes: number;
  minimumAge: number;
  posterUrl?: string | null;
  status: string;
  sessionCount: number;
  nextSessionDate?: string | null;
  nextSessionEndDate?: string | null;
  isOngoing?: boolean;
  city?: string | null;
  minPrice?: number | null;
}

export interface EventSessionDto {
  sessionId: string;
  eventId: string;
  eventTitle: string;
  category: string;
  durationMinutes: number;
  venueName: string;
  city: string;
  hallName: string;
  startTime: string;
  endTime: string;
  basePrice: number;
}

export interface EventDetailDto {
  id: string;
  title: string;
  description: string;
  category: string;
  durationMinutes: number;
  minimumAge: number;
  posterUrl?: string | null;
  status: string;
  organizerId?: string | null;
  sessions: EventSessionDto[];
}

export interface EventQueryParams {
  organizerId?: string;
  search?: string;
  city?: string;
  category?: string;
  venueId?: string;
  startDateFrom?: string;
  startDateTo?: string;
  minPrice?: number;
  maxPrice?: number;
  maxMinimumAge?: number;
  status?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  pageNumber?: number;
  pageSize?: number;
}

export interface CreateEventRequest {
  title: string;
  description: string;
  category: string;
  durationMinutes: number;
  minimumAge: number;
  posterUrl?: string | null;
}

export interface CreateEventSessionRequest {
  hallId: string;
  startTime: string;
  endTime: string;
  basePrice: number;
}

// Seat Availability
export type SeatStatus = 'Available' | 'Locked' | 'Sold' | 'Inactive';

export interface SeatAvailabilityItemDto {
  seatId: string;
  rowNumber: string;
  seatNumber: number;
  category: string;
  price: number;
  status: SeatStatus;
}

export interface SessionSeatAvailabilityResponse {
  sessionId: string;
  eventTitle: string;
  hallName: string;
  startTime: string;
  totalSeats: number;
  availableCount: number;
  lockedCount: number;
  soldCount: number;
  inactiveCount: number;
  seats: SeatAvailabilityItemDto[];
  currentUserActiveSeatCount?: number;
}

// Reservations
export interface ReservationItemDto {
  seatId: string;
  rowNumber: string;
  seatNumber: number;
  category: string;
  price: number;
}

export interface ReservationResponse {
  reservationId: string;
  sessionId: string;
  eventTitle: string;
  sessionStartTime: string;
  status: string;
  expiresAt: string;
  totalPrice: number;
  items: ReservationItemDto[];
}

export interface ExtendReservationResponse {
  reservationId: string;
  expiresAt: string;
  extensionCount: number;
  remainingExtensions: number;
}

// Payments & Tickets
export interface CreatePaymentCardInput {
  cardHolderName: string;
  cardNumber: string;
  expiry: string;
  cvc: string;
}

export interface IssuedTicketDto {
  ticketId: string;
  ticketCode: string;
  qrCode: string;
  rowNumber: string;
  seatNumber: number;
  finalPrice: number;
  status: string;
  issuedAt: string;
}

export interface PaymentDetailDto {
  paymentId: string;
  reservationId: string;
  amount: number;
  currency: string;
  providerName: string;
  providerReference: string;
  status: string;
  paidAt?: string | null;
  refundedAt?: string | null;
  failureReason?: string | null;
  tickets: IssuedTicketDto[];
}

export interface MyTicketDto {
  ticketId: string;
  ticketCode: string;
  eventTitle: string;
  venueName: string;
  hallName: string;
  sessionStartTime: string;
  rowNumber: string;
  seatNumber: number;
  finalPrice: number;
  status: string;
  issuedAt: string;
  paymentId?: string;
  qrCode?: string;
}

// Favorites & Reviews
export interface FavoriteEventDto {
  eventId: string;
  title: string;
  category: string;
  posterUrl?: string | null;
  status: string;
  favoritedAt: string;
}

export interface ReviewDto {
  id: string;
  eventId: string;
  userId: string;
  userFullName: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt?: string | null;
}

export interface EventReviewsResponse {
  eventId: string;
  averageRating: number;
  totalReviews: number;
  reviews: ReviewDto[];
}

// Notifications
export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  readAt?: string | null;
}

export interface UnreadNotificationCountDto {
  unreadCount: number;
}

// Venues & Halls
export interface VenueDto {
  id: string;
  name: string;
  city: string;
  address: string;
  hallCount: number;
}

export interface HallDto {
  id: string;
  venueId: string;
  name: string;
  totalCapacity: number;
  currentSeatCount: number;
}

export interface VenueDetailDto {
  id: string;
  name: string;
  city: string;
  address: string;
  halls: HallDto[];
}

export interface HallSeatDto {
  id: string;
  rowNumber: string;
  seatNumber: number;
  category: string;
  isActive: boolean;
}

// Reports & Dashboards
export interface DailySalesPointDto {
  date: string;
  ticketCount: number;
  revenue: number;
}

export interface RevenueByEventDto {
  eventId: string;
  eventTitle: string;
  category: string;
  ticketsSold: number;
  totalRevenue: number;
}

export interface CategoryOccupancyDto {
  category: string;
  totalSeats: number;
  soldSeats: number;
  occupancyRate: number;
}

export interface OrganizerDashboardDto {
  totalEvents: number;
  publishedEvents: number;
  totalTicketsSold: number;
  totalRevenue: number;
  refundedTickets: number;
  averageOccupancyRate: number;
  topSellingTicketType?: string | null;
  dailySales: DailySalesPointDto[];
  revenueByEvent: RevenueByEventDto[];
  categoryOccupancies: CategoryOccupancyDto[];
}

export interface NamedCountDto {
  name: string;
  count: number;
}

export interface AdminDashboardDto {
  totalUsers: number;
  totalOrganizers: number;
  totalEvents: number;
  activePublishedSessions: number;
  totalTransactionVolume: number;
  cancelledEvents: number;
  failedPaymentRate: number;
  topCities: NamedCountDto[];
  topCategories: NamedCountDto[];
  failedOutboxCount: number;
}

// SignalR Payloads
export interface SeatLockedPayload {
  sessionId: string;
  seatIds: string[];
  expiresAt: string;
  occurredAt: string;
}

export interface SeatReleasedPayload {
  sessionId: string;
  seatIds: string[];
  reason: string;
  occurredAt: string;
}

export interface SeatSoldPayload {
  sessionId: string;
  seatIds: string[];
  occurredAt: string;
}

export interface EventCancelledPayload {
  eventId: string;
  sessionId: string;
  occurredAt: string;
}

export interface AdminUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}
export interface ValidateTicketResponse {
  message?: string | null;
  ticketCode?: string | null;
  eventTitle?: string | null;
  seat?: string | null;
  status?: string | null;
}

export interface OutboxMessageDto {
  id: string;
  type?: string | null;
  payload?: string | null;
  correlationId?: string | null;
  createdAt: string;
  processedAt?: string | null;
  retryCount: number;
  errorMessage?: string | null;
}

export interface ProcessOutboxResponse {
  processedCount: number;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ExportReportResponse {
  exportId: string;
  reportType?: string | null;
  format?: string | null;
  status?: string | null;
  message?: string | null;
}

export interface UpdateEventRequest {
  title: string;
  description: string;
  category: string;
  durationMinutes: number;
  minimumAge: number;
  posterUrl?: string | null;
}
export interface EventOrganizerOptionDto {
  id: string;
  name: string;
}
