import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LoginPage from '../pages/LoginPage';
import EventsPage from '../pages/EventsPage';
import EventDetailPage from '../pages/EventDetailPage';
import SeatSelectionPage from '../pages/SeatSelectionPage';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { Layout } from '../components/Layout';
import { ConfirmModal } from '../components/ConfirmModal';
import { AgeRatingBadge } from '../components/AgeRatingBadge';
import { UnauthorizedPage } from '../pages/StatusPages';
import { ErrorState } from '../components/States';
import { useAuthStore } from '../store/authStore';
import { eventsApi, notificationsApi, paymentsApi, reservationsApi, reviewsApi } from '../api/endpoints';

vi.mock('../hooks/useSeatHub', () => ({
  useSeatHub: () => 'connected',
}));

function renderWithProviders(ui: React.ReactNode, initialEntries = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Frontend temel bileşen ve akış testleri', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().clearAuth();
  });

  it('Login formunda geçersiz girişte doğrulama hatası gösterir', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /giriş yap/i }));

    expect(await screen.findByText(/geçerli bir e-posta/i)).toBeInTheDocument();
    expect(await screen.findByText(/en az 6 karakter/i)).toBeInTheDocument();
  });

  it('Etkinlik listesi filtrelenebilir ve listelenir', async () => {
    vi.spyOn(eventsApi, 'getCategories').mockResolvedValue(['Konser', 'Tiyatro']);
    vi.spyOn(eventsApi, 'getCities').mockResolvedValue(['İstanbul', 'Ankara']);
    const listSpy = vi.spyOn(eventsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'ev-1',
          title: 'Senfoni Orkestrası Özel Konseri',
          category: 'Konser',
          durationMinutes: 120,
          minimumAge: 0,
          status: 'Published',
          sessionCount: 2,
        },
      ],
      pageNumber: 1,
      pageSize: 9,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);

    expect(await screen.findByText('Senfoni Orkestrası Özel Konseri')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Etkinlik ara');
    await user.type(searchInput, 'konser');

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'konser' }));
    });
  });

  it('Koltuk seçiminde fiyat hesaplanır ve SignalR durumu görünür', async () => {
    vi.spyOn(eventsApi, 'getSeatAvailability').mockResolvedValue({
      sessionId: 'sess-1',
      eventTitle: 'Test Konseri',
      hallName: 'Ana Salon',
      startTime: new Date(Date.now() + 86_400_000).toISOString(),
      totalSeats: 2,
      availableCount: 1,
      lockedCount: 0,
      soldCount: 1,
      inactiveCount: 0,
      seats: [
        { seatId: 's1', rowNumber: 'A', seatNumber: 1, category: 'Vip', price: 750, status: 'Available' },
        { seatId: 's2', rowNumber: 'A', seatNumber: 2, category: 'Vip', price: 750, status: 'Sold' },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/sessions/:sessionId/seats" element={<SeatSelectionPage />} />
      </Routes>,
      ['/sessions/sess-1/seats'],
    );

    expect(await screen.findByRole('heading', { name: 'Test Konseri' })).toBeInTheDocument();
    expect(screen.getByTestId('signalr-status')).toHaveTextContent('Canlı Bağlı');

    const availableSeat = screen.getByRole('button', { name: /Sıra A Koltuk 1/i });
    const soldSeat = screen.getByRole('button', { name: /Sıra A Koltuk 2/i });

    expect(soldSeat).toBeDisabled();
    await user.click(availableSeat);
    expect(availableSeat).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Sıra A - Koltuk 1/i)).toBeInTheDocument();
  });

  it('Yetkisiz rol korumalı route erişiminde Unauthorized sayfasına yönlendirir', async () => {
    useAuthStore.getState().setAuth({
      accessToken: 'fake-token',
      refreshToken: 'fake-refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      email: 'user@ticketing.com',
      role: 'Customer',
    });

    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
          <Route path="/admin" element={<div>Gizli Admin Alanı</div>} />
        </Route>
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
      </Routes>,
      ['/admin'],
    );

    expect(await screen.findByText('Yetkisiz Erişim')).toBeInTheDocument();
  });

  it('API hata ekranı mesajı ve tekrar dene butonunu gösterir', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(<ErrorState message="Sunucuya erişilemedi." onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Sunucuya erişilemedi.');
    await user.click(screen.getByRole('button', { name: /tekrar dene/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('Test ödeme formunda başarılı test kartı kısayolu ile ödeme tamamlanıp QR bilet üretilir', async () => {
    useAuthStore.getState().setAuth({
      accessToken: 'fake-token',
      refreshToken: 'fake-refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      email: 'user@ticketing.com',
      role: 'Customer',
    });

    vi.spyOn(eventsApi, 'getSeatAvailability').mockResolvedValue({
      sessionId: 'sess-1',
      eventTitle: 'Test Konseri',
      hallName: 'Ana Salon',
      startTime: new Date(Date.now() + 86_400_000).toISOString(),
      totalSeats: 1,
      availableCount: 1,
      lockedCount: 0,
      soldCount: 0,
      inactiveCount: 0,
      seats: [
        { seatId: 's1', rowNumber: 'A', seatNumber: 1, category: 'Vip', price: 500, status: 'Available' },
      ],
    });

    vi.spyOn(reservationsApi, 'create').mockResolvedValue({
      reservationId: 'res-1',
      sessionId: 'sess-1',
      eventTitle: 'Test Konseri',
      sessionStartTime: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'Pending',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      totalPrice: 500,
      items: [{ seatId: 's1', rowNumber: 'A', seatNumber: 1, category: 'Vip', price: 500 }],
    });

    const createPaymentSpy = vi.spyOn(paymentsApi, 'create').mockResolvedValue({
      paymentId: 'pay-1',
      reservationId: 'res-1',
      amount: 500,
      currency: 'TRY',
      providerName: 'StripeTest',
      providerReference: 'pi_sandbox_test123',
      status: 'Pending',
      tickets: [],
    });

    vi.spyOn(paymentsApi, 'complete').mockResolvedValue({
      paymentId: 'pay-1',
      reservationId: 'res-1',
      amount: 500,
      currency: 'TRY',
      providerName: 'StripeTest',
      providerReference: 'pi_sandbox_test123',
      status: 'Success',
      paidAt: new Date().toISOString(),
      tickets: [
        {
          ticketId: 't-1',
          ticketCode: 'TCK-TEST-4242',
          qrCode: 'QR-TEST-4242',
          rowNumber: 'A',
          seatNumber: 1,
          finalPrice: 500,
          status: 'Active',
          issuedAt: new Date().toISOString(),
        },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/sessions/:sessionId/seats" element={<SeatSelectionPage />} />
      </Routes>,
      ['/sessions/sess-1/seats'],
    );

    const seatBtn = await screen.findByRole('button', { name: /Sıra A Koltuk 1/i });
    await user.click(seatBtn);
    await user.click(screen.getByRole('button', { name: /Seçili Koltukları Rezerve Et/i }));

    expect(await screen.findByText(/Test \/ Sandbox Ödeme Ortamı/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Başarılı Test Kartı \(4242\.\.\.\)/i }));
    expect(screen.getByLabelText(/Kart Numarası/i)).toHaveValue('4242 4242 4242 4242');

    await user.click(screen.getByRole('button', { name: /Test Ödemesini Tamamla/i }));

    expect(await screen.findByText('Biletleriniz Hazır!')).toBeInTheDocument();
    expect(screen.getByText('pi_sandbox_test123')).toBeInTheDocument();
    expect(screen.getByText('TCK-TEST-4242')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Doğrula/i })).toHaveAttribute(
      'href',
      '/tickets/verify/TCK-TEST-4242',
    );
    expect(createPaymentSpy).toHaveBeenCalledWith(
      'res-1',
      'StripeTest',
      expect.any(String),
      expect.objectContaining({
        cardNumber: '4242 4242 4242 4242',
        cvc: '424',
      }),
    );
  });

  it('Tamamlanan etkinlik kartında Tamamlandı rozeti ve Etkinliği Gör bağlantısı görünür', async () => {
    vi.spyOn(eventsApi, 'getCategories').mockResolvedValue(['Konser']);
    vi.spyOn(eventsApi, 'getCities').mockResolvedValue(['İstanbul']);
    vi.spyOn(eventsApi, 'getOrganizers').mockResolvedValue([]);
    vi.spyOn(eventsApi, 'getPopular').mockResolvedValue([]);
    vi.spyOn(eventsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'ev-past',
          title: 'Geçmiş Senfoni Gecesi',
          category: 'Konser',
          durationMinutes: 90,
          minimumAge: 0,
          status: 'Completed',
          sessionCount: 1,
          nextSessionDate: new Date(Date.now() - 86_400_000).toISOString(),
        },
      ],
      pageNumber: 1,
      pageSize: 9,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);

    await user.click(screen.getByRole('button', { name: /Filtreler/i }));
    await user.selectOptions(screen.getByLabelText('Satış durumu filtresi'), 'Completed');

    expect(await screen.findByText('Geçmiş Senfoni Gecesi')).toBeInTheDocument();
    expect(screen.getByText('Tamamlandı')).toBeInTheDocument();
    expect(screen.getByText('Etkinliği Gör')).toBeInTheDocument();
    expect(screen.queryByText('Bilet Al')).not.toBeInTheDocument();
  });

  it('Kullanıcı 6 koltuk sınırına ulaştığında seçim ve rezervasyon düğmesi devre dışı kalır', async () => {
    useAuthStore.getState().setAuth({
      accessToken: 'fake-token',
      refreshToken: 'fake-refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      email: 'user@ticketing.com',
      role: 'Customer',
    });

    vi.spyOn(eventsApi, 'getSeatAvailability').mockResolvedValue({
      sessionId: 'sess-full',
      eventTitle: 'Dolu Kota Konseri',
      hallName: 'Ana Salon',
      startTime: new Date(Date.now() + 86_400_000).toISOString(),
      totalSeats: 1,
      availableCount: 1,
      lockedCount: 0,
      soldCount: 0,
      inactiveCount: 0,
      currentUserActiveSeatCount: 6,
      seats: [
        { seatId: 's1', rowNumber: 'A', seatNumber: 1, category: 'Standard', price: 250, status: 'Available' },
      ],
    });

    renderWithProviders(
      <Routes>
        <Route path="/sessions/:sessionId/seats" element={<SeatSelectionPage />} />
      </Routes>,
      ['/sessions/sess-full/seats'],
    );

    expect(await screen.findByTestId('seat-quota-badge')).toHaveTextContent(
      'Bu seans için kalan koltuk hakkınız: 0 / 6',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Bu seans için 6 koltuk sınırına ulaştınız.');
    expect(screen.getByRole('button', { name: /Sıra A Koltuk 1/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Seçili Koltukları Rezerve Et/i })).toBeDisabled();
  });

  it('Öne Çıkan Etkinlikler bölümünde geçmiş veya tamamlanmış etkinlikler gösterilmez', async () => {
    vi.spyOn(eventsApi, 'getCategories').mockResolvedValue(['Konser']);
    vi.spyOn(eventsApi, 'getCities').mockResolvedValue(['İstanbul']);
    vi.spyOn(eventsApi, 'getOrganizers').mockResolvedValue([]);
    vi.spyOn(eventsApi, 'getPopular').mockResolvedValue([
      {
        id: 'ev-past-pop',
        title: 'Geçmiş Popüler Konser',
        category: 'Konser',
        durationMinutes: 90,
        minimumAge: 0,
        status: 'Published',
        sessionCount: 1,
        nextSessionDate: new Date(Date.now() - 86_400_000).toISOString(),
      },
      {
        id: 'ev-future-pop',
        title: 'Yaklaşan Popüler Konser',
        category: 'Konser',
        durationMinutes: 120,
        minimumAge: 0,
        status: 'Published',
        sessionCount: 1,
        nextSessionDate: new Date(Date.now() + 86_400_000 * 5).toISOString(),
      },
    ]);
    vi.spyOn(eventsApi, 'list').mockResolvedValue({
      items: [],
      pageNumber: 1,
      pageSize: 9,
      totalCount: 0,
      totalPages: 0,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    renderWithProviders(<EventsPage />);

    expect(await screen.findByText('Yaklaşan Popüler Konser')).toBeInTheDocument();
    expect(screen.queryByText('Geçmiş Popüler Konser')).not.toBeInTheDocument();
  });

  it('Başlamış ama bitmemiş etkinlik kartında Devam Ediyor rozeti ve Etkinliği Gör bağlantısı görünür', async () => {
    const startTime = new Date(Date.now() - 20 * 60_000).toISOString();
    const endTime = new Date(Date.now() + 100 * 60_000).toISOString();

    vi.spyOn(eventsApi, 'getCategories').mockResolvedValue(['Konser']);
    vi.spyOn(eventsApi, 'getCities').mockResolvedValue(['İstanbul']);
    vi.spyOn(eventsApi, 'getOrganizers').mockResolvedValue([]);
    vi.spyOn(eventsApi, 'getPopular').mockResolvedValue([]);
    vi.spyOn(eventsApi, 'list').mockResolvedValue({
      items: [
        {
          id: 'ev-ongoing',
          title: 'Canlı Devam Eden Konser',
          category: 'Konser',
          durationMinutes: 120,
          minimumAge: 0,
          status: 'Published',
          sessionCount: 1,
          nextSessionDate: startTime,
          nextSessionEndDate: endTime,
          isOngoing: true,
        },
      ],
      pageNumber: 1,
      pageSize: 9,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    renderWithProviders(<EventsPage />);

    expect(await screen.findByText('Canlı Devam Eden Konser')).toBeInTheDocument();
    expect(screen.getByText('Devam Ediyor')).toBeInTheDocument();
    expect(screen.getByText('Etkinliği Gör')).toBeInTheDocument();
    expect(screen.queryByText('Tamamlandı')).not.toBeInTheDocument();
    expect(screen.queryByText('Bilet Al')).not.toBeInTheDocument();
  });

  it('Etkinlik detayında devam eden seansta Devam Ediyor rozeti ve Satış Kapandı butonu görünür', async () => {
    const startTime = new Date(Date.now() - 20 * 60_000).toISOString();
    const endTime = new Date(Date.now() + 100 * 60_000).toISOString();

    vi.spyOn(eventsApi, 'getById').mockResolvedValue({
      id: 'ev-ongoing',
      title: 'Canlı Devam Eden Konser',
      description: 'Şu an sahnede.',
      category: 'Konser',
      durationMinutes: 120,
      minimumAge: 0,
      status: 'Published',
      sessions: [
        {
          sessionId: 'sess-ongoing',
          eventId: 'ev-ongoing',
          eventTitle: 'Canlı Devam Eden Konser',
          category: 'Konser',
          durationMinutes: 120,
          venueName: 'Zorlu PSM',
          city: 'İstanbul',
          hallName: 'Ana Sahne',
          startTime,
          endTime,
          basePrice: 500,
        },
      ],
    });
    vi.spyOn(reviewsApi, 'listByEvent').mockResolvedValue({
      eventId: 'ev-ongoing',
      averageRating: 0,
      totalReviews: 0,
      reviews: [],
    });

    renderWithProviders(
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
      </Routes>,
      ['/events/ev-ongoing'],
    );

    expect(await screen.findByText('Canlı Devam Eden Konser')).toBeInTheDocument();
    expect(screen.getByText('Devam Ediyor')).toBeInTheDocument();
    const closedBtn = screen.getByRole('button', { name: /Satış Kapandı · Devam Ediyor/i });
    expect(closedBtn).toBeDisabled();
    expect(screen.queryByText('Seans Tamamlandı')).not.toBeInTheDocument();
  });

  it('ConfirmModal onay ve ESC ile kapatma işlemlerini çalıştırır', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();

    render(
      <ConfirmModal
        open
        title="Bileti İade Et"
        description="Bu işlem geri alınamaz."
        confirmLabel="İade Et"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'İade Et' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('Layout sağ üst kullanıcı butonunda e-posta yerine ad soyad gösterir', async () => {
    useAuthStore.getState().setAuth({
      accessToken: 'fake-token',
      refreshToken: 'fake-refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      email: 'organizer3@ticketing.com',
      firstName: 'Deniz',
      lastName: 'Kaya',
      role: 'Organizer',
    });
    vi.spyOn(notificationsApi, 'unreadCount').mockResolvedValue({ unreadCount: 0 });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<div>Ana Sayfa</div>} />
        </Route>
      </Routes>,
      ['/'],
    );

    const userMenuBtn = await screen.findByRole('button', { name: /Deniz Kaya/i });
    expect(userMenuBtn).toHaveTextContent('D');
    expect(userMenuBtn).toHaveTextContent('Deniz Kaya');
    expect(userMenuBtn).not.toHaveTextContent('organizer3@ticketing.com');

    await user.click(userMenuBtn);
    expect(screen.getByText('organizer3@ticketing.com')).toBeInTheDocument();
  });

  it('EventsPage varsayılan görünümde tamamlanan etkinlikleri gizler, Tamamlanan filtresinde listeler', async () => {
    vi.spyOn(eventsApi, 'getCategories').mockResolvedValue(['Konser']);
    vi.spyOn(eventsApi, 'getCities').mockResolvedValue(['İstanbul']);
    vi.spyOn(eventsApi, 'getPopular').mockResolvedValue([]);
    const listSpy = vi.spyOn(eventsApi, 'list').mockImplementation(async (params) => {
      if (params?.status === 'Completed') {
        return {
          items: [
            {
              id: 'ev-past',
              title: 'Geçmiş Caz Konseri',
              category: 'Konser',
              durationMinutes: 90,
              minimumAge: 0,
              status: 'Completed',
              sessionCount: 1,
              nextSessionDate: new Date(Date.now() - 86_400_000).toISOString(),
            },
          ],
          pageNumber: 1,
          pageSize: 9,
          totalCount: 1,
          totalPages: 1,
          hasPreviousPage: false,
          hasNextPage: false,
        };
      }
      return {
        items: [
          {
            id: 'ev-past',
            title: 'Geçmiş Caz Konseri',
            category: 'Konser',
            durationMinutes: 90,
            minimumAge: 0,
            status: 'Completed',
            sessionCount: 1,
            nextSessionDate: new Date(Date.now() - 86_400_000).toISOString(),
          },
          {
            id: 'ev-future',
            title: 'Mor ve Ötesi Senfonik',
            category: 'Konser',
            durationMinutes: 120,
            minimumAge: 0,
            status: 'Published',
            sessionCount: 1,
            nextSessionDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
          },
        ],
        pageNumber: 1,
        pageSize: 9,
        totalCount: 2,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      };
    });

    const user = userEvent.setup();
    renderWithProviders(<EventsPage />);

    expect(await screen.findByText('Mor ve Ötesi Senfonik')).toBeInTheDocument();
    expect(screen.queryByText('Geçmiş Caz Konseri')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Filtreler/i }));
    await user.selectOptions(screen.getByLabelText('Satış durumu filtresi'), 'Completed');

    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'Completed' }));
    });
    expect(await screen.findByText('Geçmiş Caz Konseri')).toBeInTheDocument();
  });

  it('SeatSelectionPage rezervasyon iptalinde önce ConfirmModal açar, onaylanınca iptal eder', async () => {
    useAuthStore.getState().setAuth({
      accessToken: 'fake-token',
      refreshToken: 'fake-refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
      email: 'user@ticketing.com',
      firstName: 'Test',
      lastName: 'Kullanıcı',
      role: 'Customer',
    });

    vi.spyOn(eventsApi, 'getSeatAvailability').mockResolvedValue({
      sessionId: 'sess-1',
      eventTitle: 'Test Konseri',
      hallName: 'Ana Salon',
      startTime: new Date(Date.now() + 86_400_000).toISOString(),
      totalSeats: 1,
      availableCount: 1,
      lockedCount: 0,
      soldCount: 0,
      inactiveCount: 0,
      currentUserActiveSeatCount: 0,
      seats: [
        { seatId: 's1', rowNumber: 'A', seatNumber: 1, category: 'Vip', price: 500, status: 'Available' },
      ],
    });

    vi.spyOn(reservationsApi, 'create').mockResolvedValue({
      reservationId: 'res-cancel-1',
      sessionId: 'sess-1',
      eventTitle: 'Test Konseri',
      sessionStartTime: new Date(Date.now() + 86_400_000).toISOString(),
      status: 'Pending',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      totalPrice: 500,
      items: [{ seatId: 's1', rowNumber: 'A', seatNumber: 1, category: 'Vip', price: 500 }],
    });

    const cancelSpy = vi.spyOn(reservationsApi, 'cancel').mockResolvedValue({} as never);

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/sessions/:sessionId/seats" element={<SeatSelectionPage />} />
      </Routes>,
      ['/sessions/sess-1/seats'],
    );

    const seatBtn = await screen.findByRole('button', { name: /Sıra A Koltuk 1/i });
    await user.click(seatBtn);
    await user.click(screen.getByRole('button', { name: /Seçili Koltukları Rezerve Et/i }));

    const cancelTrigger = await screen.findByRole('button', { name: 'İptal Et' });
    await user.click(cancelTrigger);

    expect(cancelSpy).not.toHaveBeenCalled();
    expect(
      screen.getByText('Rezervasyonu iptal etmek istediğinize emin misiniz? Seçili koltuklar serbest bırakılacak.'),
    ).toBeInTheDocument();

    const dialog = screen.getByRole('dialog');
    const confirmBtn = dialog.querySelector('button.bg-\\[\\#C5221F\\]') as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('res-cancel-1');
    });
  });

  it('AgeRatingBadge yaş sınırına göre dairesel akıllı işaret rozeti ve tooltip gösterir', () => {
    render(
      <div>
        <AgeRatingBadge minimumAge={0} />
        <AgeRatingBadge minimumAge={7} />
        <AgeRatingBadge minimumAge={13} />
        <AgeRatingBadge minimumAge={16} />
        <AgeRatingBadge minimumAge={18} size="md" showLabel />
      </div>,
    );

    expect(screen.getByRole('img', { name: 'Genel İzleyici (Tüm yaşlar)' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '7 yaş ve üzeri' })).toHaveTextContent('7+');
    expect(screen.getByRole('img', { name: '13 yaş ve üzeri' })).toHaveTextContent('13+');
    expect(screen.getByRole('img', { name: '16 yaş ve üzeri' })).toHaveTextContent('16+');
    expect(screen.getByRole('img', { name: '18 yaş ve üzeri' })).toHaveTextContent('18+');
    expect(screen.getByText('18 yaş ve üzeri')).toBeInTheDocument();
  });
});
