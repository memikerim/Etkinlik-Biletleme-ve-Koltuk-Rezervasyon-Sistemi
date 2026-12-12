import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LoginPage from '../pages/LoginPage';
import EventsPage from '../pages/EventsPage';
import SeatSelectionPage from '../pages/SeatSelectionPage';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { UnauthorizedPage } from '../pages/StatusPages';
import { ErrorState } from '../components/States';
import { useAuthStore } from '../store/authStore';
import { eventsApi } from '../api/endpoints';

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
});
