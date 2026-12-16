import { apiClient } from './client';
import type {
  AdminDashboardDto,
  AdminUserDto,
  AuthResponse,
  ChangePasswordRequest,
  CreateEventRequest,
  CreateEventSessionRequest,
  CreatePaymentCardInput,
  EventDetailDto,
  EventOrganizerOptionDto,
  EventQueryParams,
  EventReviewsResponse,
  EventSessionDto,
  EventSummaryDto,
  ExportReportResponse,
  ExtendReservationResponse,
  FavoriteEventDto,
  ForgotPasswordResponse,
  HallDto,
  HallSeatDto,
  LoginRequest,
  MyTicketDto,
  NotificationDto,
  OrganizerDashboardDto,
  OutboxMessageDto,
  PagedResult,
  PaymentDetailDto,
  ProcessOutboxResponse,
  RegisterRequest,
  ReservationResponse,
  ReviewDto,
  SessionSeatAvailabilityResponse,
  UnreadNotificationCountDto,
  UpdateEventRequest,
  UserProfileDto,
  UserRole,
  ValidateTicketResponse,
  VenueDetailDto,
  VenueDto,
} from '../types/api';

export const authApi = {
  login: (payload: LoginRequest) =>
    apiClient.post<AuthResponse>('/api/v1/auth/login', payload).then((r) => r.data),
  register: (payload: RegisterRequest) =>
    apiClient.post<AuthResponse>('/api/v1/auth/register', payload).then((r) => r.data),
  me: () => apiClient.get<UserProfileDto>('/api/v1/auth/me').then((r) => r.data),
  logout: (refreshToken: string | null) =>
    apiClient.post('/api/v1/auth/logout', { refreshToken }),
  changePassword: (payload: ChangePasswordRequest) =>
    apiClient.post('/api/v1/auth/change-password', payload),
  forgotPassword: (email: string) =>
    apiClient
      .post<ForgotPasswordResponse>('/api/v1/auth/forgot-password', { email })
      .then((r) => r.data),
  resetPassword: (payload: { email: string; token: string; newPassword: string }) =>
    apiClient.post('/api/v1/auth/reset-password', payload),
};

export const eventsApi = {
  list: (params: EventQueryParams) =>
    apiClient
      .get<PagedResult<EventSummaryDto>>('/api/v1/events', { params })
      .then((r) => r.data),
  getById: (id: string) =>
    apiClient.get<EventDetailDto>(`/api/v1/events/${id}`).then((r) => r.data),
  getCategories: () =>
    apiClient.get<string[]>('/api/v1/events/categories').then((r) => r.data),
  getCities: () => apiClient.get<string[]>('/api/v1/events/cities').then((r) => r.data),
  getOrganizers: () => apiClient.get<EventOrganizerOptionDto[]>('/api/v1/events/organizers').then((r) => r.data),
  getPopular: (limit = 6) =>
    apiClient
      .get<EventSummaryDto[]>('/api/v1/events/popular', { params: { limit } })
      .then((r) => r.data),
  getSeatAvailability: (sessionId: string) =>
    apiClient
      .get<SessionSeatAvailabilityResponse>(`/api/v1/event-sessions/${sessionId}/seat-availability`)
      .then((r) => r.data),
  create: (payload: CreateEventRequest) =>
    apiClient.post<EventSummaryDto>('/api/v1/events', payload).then((r) => r.data),
  update: (id: string, payload: UpdateEventRequest) =>
    apiClient.put<EventSummaryDto>(`/api/v1/events/${id}`, payload).then((r) => r.data),
  remove: (id: string) => apiClient.delete(`/api/v1/events/${id}`),
  publish: (id: string) => apiClient.post(`/api/v1/events/${id}/publish`),
  cancel: (id: string) => apiClient.post(`/api/v1/events/${id}/cancel`),
  createSession: (eventId: string, payload: CreateEventSessionRequest) =>
    apiClient
      .post<EventSessionDto>(`/api/v1/events/${eventId}/sessions`, payload)
      .then((r) => r.data),
};

export const reservationsApi = {
  syncExpiry: (reservationId: string) =>
    apiClient
      .post<{ reservationId: string; status: string; expiresAt: string }>(
        '/api/v1/reservations/' + reservationId + '/sync-expiry',
      )
      .then((r) => r.data),
  create: (sessionId: string, seatIds: string[], idempotencyKey: string) =>
    apiClient
      .post<ReservationResponse>(
        '/api/v1/reservations',
        { sessionId, seatIds },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .then((r) => r.data),
  getById: (id: string) =>
    apiClient.get<ReservationResponse>(`/api/v1/reservations/${id}`).then((r) => r.data),
  myReservations: () =>
    apiClient.get<ReservationResponse[]>('/api/v1/users/me/reservations').then((r) => r.data),
  cancel: (id: string) => apiClient.post(`/api/v1/reservations/${id}/cancel`),
  extend: (id: string) =>
    apiClient
      .post<ExtendReservationResponse>(`/api/v1/reservations/${id}/extend`)
      .then((r) => r.data),
};

export const paymentsApi = {
  create: (
    reservationId: string,
    provider: string,
    idempotencyKey: string,
    card?: CreatePaymentCardInput,
  ) =>
    apiClient
      .post<PaymentDetailDto>(
        '/api/v1/payments',
        { reservationId, provider, ...(card ?? {}) },
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .then((r) => r.data),
  complete: (paymentId: string) =>
    apiClient.post<PaymentDetailDto>(`/api/v1/payments/${paymentId}/complete`).then((r) => r.data),
  fail: (paymentId: string, reason?: string) =>
    apiClient
      .post<PaymentDetailDto>(`/api/v1/payments/${paymentId}/fail`, { reason })
      .then((r) => r.data),
  refund: (paymentId: string) =>
    apiClient.post<PaymentDetailDto>(`/api/v1/payments/${paymentId}/refund`).then((r) => r.data),
};

export interface TicketVerificationInfoDto {
  ticketCode: string;
  eventTitle: string;
  sessionStartTime: string;
  seatLabel: string;
  status: string;
  isValidForEntry: boolean;
  message: string;
}

export const ticketsApi = {
  verifyInfo: (code: string) =>
    apiClient.get<TicketVerificationInfoDto>(`/api/v1/tickets/verify/${encodeURIComponent(code)}`).then((r) => r.data),
  myTickets: () => apiClient.get<MyTicketDto[]>('/api/v1/tickets/my').then((r) => r.data),
  validate: (ticketCode: string) =>
    apiClient
      .post<ValidateTicketResponse>('/api/v1/tickets/validate', { ticketCode })
      .then((r) => r.data),
};

export const favoritesApi = {
  list: () => apiClient.get<FavoriteEventDto[]>('/api/v1/users/me/favorites').then((r) => r.data),
  add: (eventId: string) => apiClient.post(`/api/v1/events/${eventId}/favorite`),
  remove: (eventId: string) => apiClient.delete(`/api/v1/events/${eventId}/favorite`),
};

export const reviewsApi = {
  listByEvent: (eventId: string) =>
    apiClient.get<EventReviewsResponse>(`/api/v1/events/${eventId}/reviews`).then((r) => r.data),
  create: (eventId: string, rating: number, comment: string) =>
    apiClient
      .post<ReviewDto>(`/api/v1/events/${eventId}/reviews`, { rating, comment })
      .then((r) => r.data),
  remove: (reviewId: string) => apiClient.delete(`/api/v1/reviews/${reviewId}`),
};

export const notificationsApi = {
  list: () => apiClient.get<NotificationDto[]>('/api/v1/notifications').then((r) => r.data),
  unreadCount: () =>
    apiClient
      .get<UnreadNotificationCountDto>('/api/v1/notifications/unread-count')
      .then((r) => r.data),
  markRead: (id: string) => apiClient.patch(`/api/v1/notifications/${id}/read`),
  markAllRead: () => apiClient.patch('/api/v1/notifications/read-all'),
};

export const venuesApi = {
  list: () => apiClient.get<VenueDto[]>('/api/v1/venues').then((r) => r.data),
  getById: (id: string) =>
    apiClient.get<VenueDetailDto>(`/api/v1/venues/${id}`).then((r) => r.data),
  create: (payload: { name: string; city: string; address: string }) =>
    apiClient.post<VenueDto>('/api/v1/venues', payload).then((r) => r.data),
  remove: (id: string) => apiClient.delete(`/api/v1/venues/${id}`),
  createHall: (venueId: string, payload: { name: string; totalCapacity: number }) =>
    apiClient.post<HallDto>(`/api/v1/venues/${venueId}/halls`, payload).then((r) => r.data),
};

export const hallsApi = {
  remove: (id: string) => apiClient.delete(`/api/v1/halls/${id}`),
  getSeats: (hallId: string) =>
    apiClient.get<HallSeatDto[]>(`/api/v1/halls/${hallId}/seats`).then((r) => r.data),
  generateSeats: (
    hallId: string,
    payload: { rows: string[]; seatsPerRow: number; category: number },
  ) => apiClient.post(`/api/v1/halls/${hallId}/seats/generate`, payload).then((r) => r.data),
  updateSeatStatus: (hallId: string, seatId: string, isActive: boolean) =>
    apiClient
      .patch<HallSeatDto>(`/api/v1/halls/${hallId}/seats/${seatId}/status`, { isActive })
      .then((r) => r.data),
};

export const reportsApi = {
  organizerDashboard: () =>
    apiClient.get<OrganizerDashboardDto>('/api/v1/reports/organizer-dashboard').then((r) => r.data),
  adminDashboard: () =>
    apiClient.get<AdminDashboardDto>('/api/v1/reports/admin-dashboard').then((r) => r.data),
  downloadExport: (fileName: string) =>
    apiClient.get<Blob>('/api/v1/reports/exports/' + encodeURIComponent(fileName), { responseType: 'blob' }).then((r) => r.data),
  exportReport: (reportType: string, format: 'csv' | 'excel' | 'pdf') =>
    apiClient
      .post<ExportReportResponse>('/api/v1/reports/export', { reportType, format })
      .then((r) => r.data),
};

export const adminUsersApi = {
  list: (search?: string) =>
    apiClient
      .get<AdminUserDto[]>('/api/v1/admin/users', { params: search ? { search } : undefined })
      .then((r) => r.data),
  updateRole: (userId: string, role: UserRole) =>
    apiClient
      .patch<AdminUserDto>(`/api/v1/admin/users/${userId}/role`, { role })
      .then((r) => r.data),
};

export const outboxApi = {
  list: (onlyUnprocessed = false, limit = 50) =>
    apiClient
      .get<OutboxMessageDto[]>('/api/v1/admin/outbox', {
        params: { onlyUnprocessed, limit },
      })
      .then((r) => r.data),
  processNow: () =>
    apiClient.post<ProcessOutboxResponse>('/api/v1/admin/outbox/process-now').then((r) => r.data),
};