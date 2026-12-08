import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { eventsApi, paymentsApi, reservationsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { ErrorState, PageSkeleton } from '../components/States';
import { useSeatHub } from '../hooks/useSeatHub';
import { useAuthStore } from '../store/authStore';
import type {
  PaymentDetailDto,
  ReservationResponse,
  SeatAvailabilityItemDto,
  SeatLockedPayload,
  SeatSoldPayload,
} from '../types/api';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function SeatSelectionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const [activeReservation, setActiveReservation] = useState<ReservationResponse | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [paymentResult, setPaymentResult] = useState<PaymentDetailDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['session-seats', sessionId],
    queryFn: () => eventsApi.getSeatAvailability(sessionId!),
    enabled: Boolean(sessionId),
  });

  const handleSeatLocked = useCallback(
    (payload: SeatLockedPayload) => {
      setSelectedSeatIds((prev) => {
        const conflicted = prev.filter((id) => payload.seatIds.includes(id));
        if (conflicted.length > 0 && !activeReservation) {
          setConflictAlert('Seçtiğiniz koltuklardan biri başka bir kullanıcı tarafından kilitlendi.');
        }
        return prev.filter((id) => !payload.seatIds.includes(id));
      });
      queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
    },
    [activeReservation, queryClient, sessionId],
  );

  const handleSeatReleased = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
  }, [queryClient, sessionId]);

  const handleSeatSold = useCallback(
    (payload: SeatSoldPayload) => {
      setSelectedSeatIds((prev) => prev.filter((id) => !payload.seatIds.includes(id)));
      queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
    },
    [queryClient, sessionId],
  );

  const handleReconnected = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
  }, [queryClient, sessionId]);

  const signalRStatus = useSeatHub({
    sessionId,
    onSeatLocked: handleSeatLocked,
    onSeatReleased: handleSeatReleased,
    onSeatSold: handleSeatSold,
    onEventCancelled: () => {
      setConflictAlert('Bu etkinlik iptal edildi.');
      refetch();
    },
    onReconnected: handleReconnected,
  });

  useEffect(() => {
    if (!activeReservation) return;
    const updateTimer = () => {
      const diff = Math.floor((new Date(activeReservation.expiresAt).getTime() - Date.now()) / 1000);
      setRemainingSeconds(Math.max(0, diff));
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [activeReservation]);

  const seatsByRow = useMemo(() => {
    const map = new Map<string, SeatAvailabilityItemDto[]>();
    if (!data) return map;
    for (const seat of data.seats) {
      const list = map.get(seat.rowNumber) ?? [];
      list.push(seat);
      map.set(seat.rowNumber, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.seatNumber - b.seatNumber);
    }
    return map;
  }, [data]);

  const selectedSeats = useMemo(
    () => (data?.seats ?? []).filter((s) => selectedSeatIds.includes(s.seatId)),
    [data, selectedSeatIds],
  );

  const estimatedTotal = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + s.price, 0),
    [selectedSeats],
  );

  const toggleSeat = (seat: SeatAvailabilityItemDto) => {
    if (seat.status !== 'Available' || activeReservation) return;
    setConflictAlert(null);
    setActionError(null);
    setSelectedSeatIds((prev) =>
      prev.includes(seat.seatId) ? prev.filter((id) => id !== seat.seatId) : [...prev, seat.seatId],
    );
  };

  const reserveMutation = useMutation({
    mutationFn: () => {
      const idempotencyKey = crypto.randomUUID();
      return reservationsApi.create(sessionId!, selectedSeatIds, idempotencyKey);
    },
    onSuccess: (reservation) => {
      setActiveReservation(reservation);
      setSelectedSeatIds([]);
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
    },
    onError: (err) => {
      setActionError(extractProblemMessage(err, 'Rezervasyon oluşturulamadı.'));
      refetch();
    },
  });

  const extendMutation = useMutation({
    mutationFn: () => reservationsApi.extend(activeReservation!.reservationId),
    onSuccess: (res) => {
      setActiveReservation((prev) => (prev ? { ...prev, expiresAt: res.expiresAt } : null));
      setActionError(null);
    },
    onError: (err) => setActionError(extractProblemMessage(err, 'Süre uzatılamadı.')),
  });

  const cancelReservationMutation = useMutation({
    mutationFn: () => reservationsApi.cancel(activeReservation!.reservationId),
    onSuccess: () => {
      setActiveReservation(null);
      setRemainingSeconds(0);
      queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
    },
    onError: (err) => setActionError(extractProblemMessage(err, 'Rezervasyon iptal edilemedi.')),
  });

  const paymentMutation = useMutation({
    mutationFn: async (simulateFailure: boolean) => {
      const payment = await paymentsApi.create(
        activeReservation!.reservationId,
        simulateFailure ? 'FailedPaymentProvider' : 'MockPaymentProvider',
        crypto.randomUUID(),
      );
      if (simulateFailure) {
        return paymentsApi.fail(payment.paymentId, 'Simüle edilmiş kart limiti yetersiz.');
      }
      return paymentsApi.complete(payment.paymentId);
    },
    onSuccess: (result) => {
      setPaymentResult(result);
      setActiveReservation(null);
      queryClient.invalidateQueries({ queryKey: ['session-seats', sessionId] });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err) => setActionError(extractProblemMessage(err, 'Ödeme işlemi başarısız oldu.')),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError || !data) {
    return (
      <ErrorState
        message={extractProblemMessage(error, 'Koltuk planı yüklenemedi.')}
        onRetry={() => refetch()}
      />
    );
  }

  const isExpired = Boolean(activeReservation) && remainingSeconds <= 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{data.eventTitle}</h1>
          <p className="text-sm text-slate-500">
            {data.hallName} &bull;{' '}
            {new Date(data.startTime).toLocaleString('tr-TR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            data-testid="signalr-status"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              signalRStatus === 'connected'
                ? 'bg-emerald-50 text-emerald-700'
                : signalRStatus === 'reconnecting'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {signalRStatus === 'connected' ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            {signalRStatus === 'connected'
              ? 'Canlı Bağlı'
              : signalRStatus === 'reconnecting'
                ? 'Yeniden Bağlanıyor...'
                : 'Bağlantı Yok'}
          </span>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Yenile
          </button>
        </div>
      </div>

      {conflictAlert && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          {conflictAlert}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
        >
          {actionError}
        </div>
      )}

      {paymentResult && (
        <div
          className={`rounded-2xl border p-6 ${
            paymentResult.status === 'Successful'
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-red-200 bg-red-50'
          }`}
        >
          <div className="flex items-center gap-3">
            {paymentResult.status === 'Successful' ? (
              <CheckCircle2 className="h-7 w-7 text-emerald-600" />
            ) : (
              <XCircle className="h-7 w-7 text-red-600" />
            )}
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {paymentResult.status === 'Successful'
                  ? 'Ödeme Başarılı — Biletleriniz Hazır!'
                  : 'Ödeme Başarısız — Koltuklar Serbest Bırakıldı'}
              </h2>
              <p className="text-sm text-slate-600">
                Referans: {paymentResult.providerReference}
                {paymentResult.failureReason ? ` • ${paymentResult.failureReason}` : ''}
              </p>
            </div>
          </div>

          {paymentResult.tickets.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {paymentResult.tickets.map((t) => (
                <div key={t.ticketId} className="rounded-xl border border-emerald-200 bg-white p-4">
                  <p className="font-mono text-xs font-bold text-indigo-600">{t.ticketCode}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    Sıra {t.rowNumber} — Koltuk {t.seatNumber}
                  </p>
                  <p className="mt-1 break-all font-mono text-[11px] text-slate-500">
                    QR: {t.qrCode}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4">
            <Link
              to="/my-tickets"
              className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Biletlerime Git
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="mb-6 rounded-xl bg-slate-800 py-2 text-center text-xs font-bold tracking-widest text-white uppercase">
            SAHNE / PERDE
          </div>

          <div className="space-y-3 overflow-x-auto pb-2">
            {Array.from(seatsByRow.entries()).map(([row, seats]) => (
              <div key={row} className="flex items-center gap-3">
                <span className="w-8 shrink-0 text-center text-sm font-bold text-slate-600">
                  {row}
                </span>
                <div className="flex flex-wrap gap-2">
                  {seats.map((seat) => {
                    const isSelected = selectedSeatIds.includes(seat.seatId);
                    let colorClass =
                      'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100';
                    if (isSelected) {
                      colorClass = 'border-indigo-600 bg-indigo-600 text-white shadow-sm';
                    } else if (seat.status === 'Locked') {
                      colorClass = 'border-amber-300 bg-amber-100 text-amber-800 cursor-not-allowed';
                    } else if (seat.status === 'Sold') {
                      colorClass = 'border-slate-300 bg-slate-200 text-slate-500 cursor-not-allowed';
                    } else if (seat.status === 'Inactive') {
                      colorClass =
                        'border-dashed border-slate-200 bg-slate-50 text-slate-300 cursor-not-allowed';
                    }

                    return (
                      <button
                        key={seat.seatId}
                        type="button"
                        disabled={seat.status !== 'Available' || Boolean(activeReservation)}
                        onClick={() => toggleSeat(seat)}
                        aria-label={`Sıra ${seat.rowNumber} Koltuk ${seat.seatNumber} (${seat.category}) - ${seat.status}`}
                        aria-pressed={isSelected}
                        className={`flex h-10 w-10 items-center justify-center rounded-lg border text-xs font-bold transition ${colorClass}`}
                      >
                        {seat.rowNumber}
                        {seat.seatNumber}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded border border-emerald-300 bg-emerald-50" />
              Boş ({data.availableCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded bg-indigo-600" />
              Seçili ({selectedSeatIds.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded border border-amber-300 bg-amber-100" />
              Geçici Kilitli ({data.lockedCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded border border-slate-300 bg-slate-200" />
              Dolu / Satıldı ({data.soldCount})
            </span>
          </div>
        </div>

        <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Rezervasyon Özeti</h2>

          {activeReservation ? (
            <div className="space-y-4">
              <div
                className={`flex items-center justify-between rounded-xl p-4 ${
                  isExpired ? 'bg-red-50 text-red-800' : 'bg-indigo-50 text-indigo-900'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="h-5 w-5" />
                  <span>{isExpired ? 'Süre Doldu' : 'Kalan Süre'}</span>
                </div>
                <span data-testid="reservation-countdown" className="font-mono text-xl font-bold">
                  {formatCountdown(remainingSeconds)}
                </span>
              </div>

              {isExpired && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  Rezervasyon süreniz doldu. Lütfen yeniden koltuk seçin.
                </p>
              )}

              <ul className="divide-y divide-slate-100 text-sm">
                {activeReservation.items.map((item) => (
                  <li key={item.seatId} className="flex justify-between py-2">
                    <span>
                      Sıra {item.rowNumber} - Koltuk {item.seatNumber} ({item.category})
                    </span>
                    <span className="font-semibold">
                      {item.price.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                <span>Toplam Tutar</span>
                <span className="text-indigo-600">
                  {activeReservation.totalPrice.toLocaleString('tr-TR', {
                    style: 'currency',
                    currency: 'TRY',
                  })}
                </span>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  disabled={isExpired || paymentMutation.isPending}
                  onClick={() => paymentMutation.mutate(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CreditCard className="h-4 w-4" />
                  {paymentMutation.isPending ? 'İşleniyor...' : 'Ödemeyi Tamamla (Başarılı)'}
                </button>
                <button
                  type="button"
                  disabled={isExpired || paymentMutation.isPending}
                  onClick={() => paymentMutation.mutate(true)}
                  className="w-full rounded-xl border border-red-200 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Başarısız Ödeme Simüle Et
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isExpired || extendMutation.isPending}
                    onClick={() => extendMutation.mutate()}
                    className="rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Süreyi Uzat (+5 dk)
                  </button>
                  <button
                    type="button"
                    disabled={cancelReservationMutation.isPending}
                    onClick={() => cancelReservationMutation.mutate()}
                    className="rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    İptal Et
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {selectedSeats.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Başlamak için oturma planından müsait koltuklara tıklayın.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {selectedSeats.map((s) => (
                      <li key={s.seatId} className="flex justify-between py-2">
                        <span>
                          Sıra {s.rowNumber} - Koltuk {s.seatNumber} ({s.category})
                        </span>
                        <span className="font-semibold">
                          {s.price.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                    <span>Tahmini Toplam</span>
                    <span className="text-indigo-600">
                      {estimatedTotal.toLocaleString('tr-TR', {
                        style: 'currency',
                        currency: 'TRY',
                      })}
                    </span>
                  </div>
                </>
              )}

              {accessToken ? (
                <button
                  type="button"
                  disabled={selectedSeatIds.length === 0 || reserveMutation.isPending}
                  onClick={() => reserveMutation.mutate()}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {reserveMutation.isPending ? 'Koltuklar Kilitleniyor...' : 'Rezervasyon Oluştur'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Rezervasyon İçin Giriş Yap
                </button>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
