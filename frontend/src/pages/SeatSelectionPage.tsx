import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  Music,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import { eventsApi, paymentsApi, reservationsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { useSeatHub } from '../hooks/useSeatHub';
import { useAuthStore } from '../store/authStore';
import { ErrorState, PageSkeleton } from '../components/States';
import { translateSeatCategory } from '../utils/labels';
import type {
  PaymentDetailDto,
  ReservationResponse,
  SeatAvailabilityItemDto,
  SeatLockedPayload,
  SeatSoldPayload,
} from '../types/api';

const MAX_SEATS = 6;

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
  }).format(amount);
}

function formatRemaining(expiresAt: string, nowMs: number) {
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
  const m = String(Math.floor(diffSec / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return { text: `${m}:${s}`, expired: diffSec <= 0 };
}

function SeatIconButton({
  seat,
  isSelected,
  isMyReserved,
  disabled,
  onClick,
}: {
  seat: SeatAvailabilityItemDto;
  isSelected: boolean;
  isMyReserved: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const isVip = seat.category.toLowerCase().includes('vip');
  const isLockedByOther = seat.status === 'Locked' && !isMyReserved;
  const label = `${seat.rowNumber}${seat.seatNumber}`;

  let fillClass =
    'bg-emerald-100 border-emerald-400 text-emerald-900 hover:bg-emerald-200 hover:-translate-y-0.5';
  let armrestClass = 'bg-emerald-400';

  if (isSelected || isMyReserved) {
    fillClass = 'bg-indigo-600 border-indigo-700 text-white shadow-md ring-2 ring-indigo-300';
    armrestClass = 'bg-indigo-800';
  } else if (seat.status === 'Sold' || seat.status === 'Inactive') {
    fillClass = 'bg-slate-100 border-slate-300 text-slate-400 cursor-not-allowed';
    armrestClass = 'bg-slate-300';
  } else if (isLockedByOther) {
    fillClass =
      'bg-orange-50 border-dashed border-orange-400 text-orange-700 cursor-not-allowed opacity-95';
    armrestClass = 'bg-orange-400';
  } else if (isVip) {
    fillClass =
      'bg-amber-100/90 border-amber-400 text-amber-950 hover:bg-amber-200 hover:-translate-y-0.5';
    armrestClass = 'bg-amber-500';
  }

  const tooltip = isLockedByOther
    ? `Sıra ${seat.rowNumber} - Koltuk ${seat.seatNumber} • Başka bir kullanıcı tarafından geçici olarak rezerve edildi`
    : seat.status === 'Sold'
      ? `Sıra ${seat.rowNumber} - Koltuk ${seat.seatNumber} • Satıldı`
      : `Sıra ${seat.rowNumber} - Koltuk ${seat.seatNumber} (${translateSeatCategory(seat.category)}) • ${formatCurrency(seat.price)}`;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={isSelected || isMyReserved}
      aria-label={`Sıra ${seat.rowNumber} Koltuk ${seat.seatNumber} (${translateSeatCategory(seat.category)})`}
      title={tooltip}
      className={`group relative flex h-11 w-11 flex-col items-center justify-center rounded-t-xl rounded-b-md border-2 text-xs font-bold transition-all duration-150 ${fillClass}`}
    >
      {isLockedByOther && (
        <span
          aria-hidden="true"
          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-white shadow-xs ring-2 ring-white"
        >
          <Lock className="h-2.5 w-2.5" />
        </span>
      )}
      <span>{label}</span>
      <span className={`absolute -bottom-1 left-1.5 right-1.5 h-1 rounded-full ${armrestClass}`} />
    </button>
  );
}

export default function SeatSelectionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const isAuthenticated = Boolean(accessToken);

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [reservation, setReservation] = useState<ReservationResponse | null>(null);
  const [completedPayment, setCompletedPayment] = useState<PaymentDetailDto | null>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const restoredPendingRef = useRef(false);
  const loadedResumeIdRef = useRef<string | null>(null);
  const warnedReservationIdRef = useRef<string | null>(null);
  const syncingExpiryIdRef = useRef<string | null>(null);
  const [isSyncingExpiry, setIsSyncingExpiry] = useState(false);

  const resumeReservationId = searchParams.get('reservationId');

  const clearResumeParam = useCallback(() => {
    if (!searchParams.has('reservationId')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('reservationId');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const availabilityQuery = useQuery({
    queryKey: ['seat-availability', sessionId],
    queryFn: () => eventsApi.getSeatAvailability(sessionId!),
    enabled: Boolean(sessionId),
  });

  // Misafir olarak secilen koltuklari giris sonrasinda geri yukle
  useEffect(() => {
    if (!sessionId || !isAuthenticated || !availabilityQuery.data || restoredPendingRef.current) return;
    const storageKey = `pending-seats:${sessionId}`;
    const raw = window.sessionStorage.getItem(storageKey);
    restoredPendingRef.current = true;
    if (!raw) return;

    window.sessionStorage.removeItem(storageKey);
    try {
      const savedIds = JSON.parse(raw) as unknown;
      if (!Array.isArray(savedIds) || savedIds.length === 0) return;

      const availableSet = new Set(
        availabilityQuery.data.seats.filter((s) => s.status === 'Available').map((s) => s.seatId),
      );
      const validIds = savedIds
        .filter((id): id is string => typeof id === 'string' && availableSet.has(id))
        .slice(0, MAX_SEATS);

      if (validIds.length > 0) {
        setSelectedSeatIds(validIds);
      }
      if (validIds.length < savedIds.length) {
        setAlertMessage('Giriş sırasında seçtiğiniz bazı koltuklar başka kullanıcılar tarafından alındı; hâlâ müsait olanlar seçili bırakıldı.');
      }
    } catch {
      // Gecersiz storage verisini yoksay
    }
  }, [sessionId, isAuthenticated, availabilityQuery.data]);

  // "Rezervasyonlarim" sayfasindan "Odemeye Devam Et" ile gelindiyse rezervasyonu yukle
  useEffect(() => {
    if (!resumeReservationId || !isAuthenticated || !sessionId || reservation || completedPayment) return;
    if (loadedResumeIdRef.current === resumeReservationId) return;
    loadedResumeIdRef.current = resumeReservationId;

    reservationsApi
      .getById(resumeReservationId)
      .then((res) => {
        if (
          res.sessionId === sessionId &&
          res.status === 'Pending' &&
          new Date(res.expiresAt).getTime() > Date.now()
        ) {
          setReservation(res);
          setSelectedSeatIds([]);
          setNowMs(Date.now());
          setAlertMessage(null);
        } else {
          setAlertMessage('Bu rezervasyon artık aktif değil veya süresi dolmuş. Yeni koltuk seçebilirsiniz.');
          clearResumeParam();
        }
      })
      .catch((err) => {
        setAlertMessage(extractProblemMessage(err, 'Rezervasyon bilgisi yüklenemedi.'));
        clearResumeParam();
      });
  }, [resumeReservationId, isAuthenticated, sessionId, reservation, completedPayment, clearResumeParam]);

  useEffect(() => {
    if (!reservation) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [reservation]);

  const refetchAvailability = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['seat-availability', sessionId] });
  }, [queryClient, sessionId]);

  // Son 2 dakikaya girildiginde sunucudan yaklasan sure bildirimini aninda olustur
  useEffect(() => {
    if (!reservation) return;
    const remainingMs = new Date(reservation.expiresAt).getTime() - nowMs;
    if (remainingMs <= 0 || remainingMs > 120_000) return;
    if (warnedReservationIdRef.current === reservation.reservationId) return;

    warnedReservationIdRef.current = reservation.reservationId;
    reservationsApi
      .syncExpiry(reservation.reservationId)
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
      })
      .catch(() => {
        // Arka plan isi yedek olarak calismaya devam eder
      });
  }, [reservation, nowMs, queryClient]);

  // Sure doldugunda koltugun serbest kaldigini ancak sunucu onayladiktan sonra goster
  useEffect(() => {
    if (!reservation) return;
    if (new Date(reservation.expiresAt).getTime() > nowMs) return;
    if (syncingExpiryIdRef.current === reservation.reservationId) return;

    const targetId = reservation.reservationId;
    syncingExpiryIdRef.current = targetId;
    setIsSyncingExpiry(true);

    let cancelled = false;
    const confirmExpiryOnServer = async () => {
      for (let attempt = 0; attempt < 6; attempt++) {
        if (cancelled) return;
        try {
          const synced = await reservationsApi.syncExpiry(targetId);
          if (synced.status !== 'Pending') {
            if (cancelled) return;
            setReservation(null);
            setIsSyncingExpiry(false);
            syncingExpiryIdRef.current = null;
            clearResumeParam();
            setAlertMessage(
              'Rezervasyon süreniz doldu. Kilitli koltuklar serbest bırakıldı; dilerseniz yeniden koltuk seçebilirsiniz.',
            );
            refetchAvailability();
            queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
            queryClient.invalidateQueries({ queryKey: ['notifications'] });
            queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
            return;
          }
        } catch {
          // Yeniden denenecek
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }

      if (!cancelled) {
        setIsSyncingExpiry(false);
        syncingExpiryIdRef.current = null;
        refetchAvailability();
        queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      }
    };

    void confirmExpiryOnServer();
    return () => {
      cancelled = true;
    };
  }, [reservation, nowMs, clearResumeParam, refetchAvailability, queryClient]);

  const handleSeatLocked = useCallback(
    (payload: SeatLockedPayload) => {
      setSelectedSeatIds((prev) => {
        const conflict = prev.some((id) => payload.seatIds.includes(id));
        if (conflict) {
          setAlertMessage('Seçtiğiniz koltuklardan biri başka bir kullanıcı tarafından kilitlendi.');
        }
        return prev.filter((id) => !payload.seatIds.includes(id));
      });
      refetchAvailability();
    },
    [refetchAvailability],
  );

  const handleSeatReleased = useCallback(
    () => {
      refetchAvailability();
    },
    [refetchAvailability],
  );

  const handleSeatSold = useCallback(
    (payload: SeatSoldPayload) => {
      setSelectedSeatIds((prev) => prev.filter((id) => !payload.seatIds.includes(id)));
      refetchAvailability();
    },
    [refetchAvailability],
  );

  const handleEventCancelled = useCallback(() => {
    setAlertMessage('Bu etkinlik veya seans iptal edildi.');
    setSelectedSeatIds([]);
    setReservation(null);
    clearResumeParam();
    refetchAvailability();
  }, [clearResumeParam, refetchAvailability]);

  const hubStatus = useSeatHub({
    sessionId,
    onSeatLocked: handleSeatLocked,
    onSeatReleased: handleSeatReleased,
    onSeatSold: handleSeatSold,
    onEventCancelled: handleEventCancelled,
    onReconnected: refetchAvailability,
  });

  const reserveMutation = useMutation({
    mutationFn: () => {
      const idemKey = `res-${sessionId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      return reservationsApi.create(sessionId!, selectedSeatIds, idemKey);
    },
    onSuccess: (data) => {
      setReservation(data);
      setNowMs(Date.now());
      setSelectedSeatIds([]);
      setAlertMessage(null);
      refetchAvailability();
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
    },
    onError: (err) => setAlertMessage(extractProblemMessage(err)),
  });

  const completePaymentMutation = useMutation({
    mutationFn: async () => {
      if (!reservation) throw new Error('Aktif rezervasyon bulunamadı.');
      const payKey = `pay-${reservation.reservationId}-${Date.now()}`;
      const payment = await paymentsApi.create(reservation.reservationId, 'Mock', payKey);
      return paymentsApi.complete(payment.paymentId);
    },
    onSuccess: (payment) => {
      setCompletedPayment(payment);
      setReservation(null);
      clearResumeParam();
      setAlertMessage(null);
      refetchAvailability();
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
    },
    onError: (err) => setAlertMessage(extractProblemMessage(err)),
  });

  const failPaymentMutation = useMutation({
    mutationFn: async () => {
      if (!reservation) throw new Error('Aktif rezervasyon bulunamadı.');
      const payKey = `pay-fail-${reservation.reservationId}-${Date.now()}`;
      const payment = await paymentsApi.create(reservation.reservationId, 'Mock', payKey);
      return paymentsApi.fail(payment.paymentId, 'Simüle edilen kart reddi');
    },
    onSuccess: () => {
      setReservation(null);
      clearResumeParam();
      setAlertMessage(
        'Ödeme başarısız oldu. Rezervasyonunuz iptal edildi ve seçili koltuklar serbest bırakıldı. Yeniden koltuk seçerek tekrar deneyebilirsiniz.',
      );
      refetchAvailability();
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
    },
    onError: (err) => setAlertMessage(extractProblemMessage(err)),
  });

  const extendMutation = useMutation({
    mutationFn: () => reservationsApi.extend(reservation!.reservationId),
    onSuccess: (res) => {
      setReservation((prev) => (prev ? { ...prev, expiresAt: res.expiresAt } : null));
      setNowMs(Date.now());
      setAlertMessage(null);
    },
    onError: (err) => setAlertMessage(extractProblemMessage(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: () => reservationsApi.cancel(reservation!.reservationId),
    onSuccess: () => {
      setReservation(null);
      clearResumeParam();
      setAlertMessage(null);
      refetchAvailability();
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
    },
    onError: (err) => setAlertMessage(extractProblemMessage(err)),
  });

  const rows = useMemo(() => {
    const seats = availabilityQuery.data?.seats ?? [];
    const grouped = new Map<string, SeatAvailabilityItemDto[]>();
    for (const seat of seats) {
      const list = grouped.get(seat.rowNumber) ?? [];
      list.push(seat);
      grouped.set(seat.rowNumber, list);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([rowNumber, list]) => ({
        rowNumber,
        isVipRow: list.some((s) => s.category.toLowerCase().includes('vip')),
        seats: [...list].sort((a, b) => a.seatNumber - b.seatNumber),
      }));
  }, [availabilityQuery.data]);

  const selectedSeats = useMemo(() => {
    const seats = availabilityQuery.data?.seats ?? [];
    return seats.filter((s) => selectedSeatIds.includes(s.seatId));
  }, [availabilityQuery.data, selectedSeatIds]);

  const reservedSeatIds = useMemo(
    () => new Set(reservation?.items.map((i) => i.seatId) ?? []),
    [reservation],
  );

  const toggleSeat = (seat: SeatAvailabilityItemDto) => {
    if (reservation || seat.status !== 'Available') return;
    setAlertMessage(null);
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.seatId)) {
        return prev.filter((id) => id !== seat.seatId);
      }
      if (prev.length >= MAX_SEATS) {
        setAlertMessage(`Tek seferde en fazla ${MAX_SEATS} koltuk seçebilirsiniz.`);
        return prev;
      }
      return [...prev, seat.seatId];
    });
  };

  if (availabilityQuery.isLoading) return <PageSkeleton />;
  if (availabilityQuery.isError || !availabilityQuery.data) {
    return (
      <ErrorState
        message={extractProblemMessage(availabilityQuery.error)}
        onRetry={() => availabilityQuery.refetch()}
      />
    );
  }

  const data = availabilityQuery.data;
  const countdown = reservation ? formatRemaining(reservation.expiresAt, nowMs) : null;
  const remainingSeconds = reservation ? Math.max(0, Math.floor((new Date(reservation.expiresAt).getTime() - nowMs) / 1000)) : null;
  const isExpiringSoon = remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 120;
  const summaryTotal = reservation
    ? reservation.totalPrice
    : selectedSeats.reduce((acc, s) => acc + s.price, 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Event Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <Music className="h-6 w-6" />
          </div>
          <div>
            <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
              Canlı Seans
            </span>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {data.eventTitle}
            </h1>
            <p className="text-sm text-slate-500">
              {data.hallName} •{' '}
              {new Date(data.startTime).toLocaleString('tr-TR', {
                dateStyle: 'long',
                timeStyle: 'short',
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            data-testid="signalr-status"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              hubStatus === 'connected'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : hubStatus === 'connecting' || hubStatus === 'reconnecting'
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-slate-200 bg-slate-100 text-slate-600'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                hubStatus === 'connected'
                  ? 'animate-pulse bg-emerald-500'
                  : hubStatus === 'connecting' || hubStatus === 'reconnecting'
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
              }`}
            />
            {hubStatus === 'connected'
              ? 'Canlı Bağlı'
              : hubStatus === 'reconnecting'
                ? 'Yeniden Bağlanıyor'
                : hubStatus === 'connecting'
                  ? 'Bağlanıyor'
                  : 'Çevrimdışı'}
          </span>

          <button
            type="button"
            onClick={() => availabilityQuery.refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Yenile
          </button>
        </div>
      </div>

      {isExpiringSoon && (
        <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
          <Clock className="h-4 w-4 shrink-0 text-rose-600" />
          <span>Rezervasyon sürenizin dolmasına 2 dakikadan az kaldı. Ödemeyi tamamlayın veya süreyi uzatın.</span>
        </div>
      )}

      {isSyncingExpiry && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <Clock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Rezervasyon süresi doldu. Koltuk kilidi sunucuda güncelleniyor...</span>
        </div>
      )}

      {alertMessage && (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{alertMessage}</span>
        </div>
      )}

      {completedPayment ? (
        <div className="mx-auto max-w-2xl rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-2xl font-bold text-slate-900">Biletleriniz Hazır!</h2>
          <p className="mt-1 text-sm text-slate-600">
            Ödemeniz başarıyla tamamlandı. QR biletleriniz hesabınıza tanımlandı.
          </p>

          <div className="mt-6 space-y-2 text-left">
            {completedPayment.tickets.map((t) => (
              <div
                key={t.ticketId}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
              >
                <div className="flex items-center gap-2 font-semibold text-slate-800">
                  <Ticket className="h-4 w-4 text-indigo-600" />
                  <span>
                    Sıra {t.rowNumber} - Koltuk {t.seatNumber}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-indigo-700">
                  {t.ticketCode}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/my-tickets"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              QR Biletlerimi Aç
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Etkinliklere Dön
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Stage + Seat Map */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-8">
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-900">Koltuk Seçimi</h2>
              <p className="text-xs text-slate-500">
                Lütfen oturmak istediğiniz koltuğu seçiniz • En fazla {MAX_SEATS} koltuk
              </p>
            </div>

            {/* Curved Stage Arc */}
            <div className="mx-auto mb-8 max-w-lg">
              <div className="relative flex flex-col items-center">
                <svg viewBox="0 0 400 54" className="w-full overflow-visible">
                  <path
                    d="M 20 8 Q 200 52 380 8"
                    fill="none"
                    stroke="#cbd5e1"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 35 16 Q 200 54 365 16"
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="-mt-9 text-xs font-bold tracking-[0.25em] text-slate-500">
                  SAHNE
                </span>
              </div>
            </div>

            {/* Seat Rows */}
            <div className="overflow-x-auto pb-2">
              <div className="mx-auto flex min-w-max flex-col items-center gap-3.5">
                {rows.map((row) => (
                  <div key={row.rowNumber} className="flex items-center gap-4">
                    <div className="flex w-16 justify-end">
                      {row.isVipRow ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          {row.rowNumber} (VIP)
                        </span>
                      ) : (
                        <span className="pr-2 text-xs font-bold text-slate-500">
                          {row.rowNumber}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {row.seats.map((seat) => {
                        const isSelected = selectedSeatIds.includes(seat.seatId);
                        const isMyReserved = reservedSeatIds.has(seat.seatId);
                        const isDisabled =
                          Boolean(reservation) ||
                          (seat.status !== 'Available' && !isSelected);

                        return (
                          <SeatIconButton
                            key={seat.seatId}
                            seat={seat}
                            isSelected={isSelected}
                            isMyReserved={isMyReserved}
                            disabled={isDisabled}
                            onClick={() => toggleSeat(seat)}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* Legend */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-5 rounded-2xl bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded border border-emerald-400 bg-emerald-100" />
                Boş ({data.availableCount})
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded border border-amber-400 bg-amber-100" />
                VIP
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded border border-indigo-700 bg-indigo-600" />
                Seçili ({reservation ? reservation.items.length : selectedSeatIds.length})
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="relative inline-flex h-4 w-4 items-center justify-center rounded border border-dashed border-orange-400 bg-orange-50 text-orange-600">
                  <Lock className="h-2.5 w-2.5" />
                </span>
                Rezerve / Kilitli ({data.lockedCount})
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3.5 w-3.5 rounded border border-slate-300 bg-slate-100" />
                Dolu / Satıldı ({data.soldCount + data.inactiveCount})
              </span>
            </div>
          </div>

          {/* Right: Ticket-Stub Reservation Summary */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">Rezervasyon Özeti</h2>
                {countdown && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                      countdown.expired
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    Kalan Süre: {countdown.text}
                  </span>
                )}
              </div>

              <div className="mt-4">
                <p className="text-sm font-bold text-slate-900">{data.eventTitle}</p>
                <p className="mt-0.5 text-xs font-medium text-slate-600">{data.hallName}</p>
                <p className="text-xs text-slate-500">
                  {new Date(data.startTime).toLocaleString('tr-TR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>

              <div className="mt-5 space-y-2.5">
                {reservation ? (
                  reservation.items.map((item) => (
                    <div
                      key={item.seatId}
                      className="flex items-center justify-between text-sm text-slate-700"
                    >
                      <span>
                        Sıra {item.rowNumber} - Koltuk {item.seatNumber} ({translateSeatCategory(item.category)})
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(item.price)}
                      </span>
                    </div>
                  ))
                ) : selectedSeats.length > 0 ? (
                  selectedSeats.map((seat) => (
                    <div
                      key={seat.seatId}
                      className="flex items-center justify-between text-sm text-slate-700"
                    >
                      <span>
                        Sıra {seat.rowNumber} - Koltuk {seat.seatNumber} ({translateSeatCategory(seat.category)})
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(seat.price)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="rounded-xl bg-slate-50 px-3.5 py-4 text-center text-xs text-slate-500">
                    Devam etmek için soldaki haritadan en az bir koltuk seçin.
                  </p>
                )}
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
                <div className="flex justify-between text-slate-500">
                  <span>Koltuk Bedeli</span>
                  <span className="font-medium text-slate-800">{formatCurrency(summaryTotal)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Hizmet Bedeli</span>
                  <span className="font-medium text-slate-800">{formatCurrency(0)}</span>
                </div>
                <div className="flex items-baseline justify-between pt-2">
                  <span className="text-base font-bold text-slate-900">Toplam Tutar</span>
                  <span className="text-xl font-extrabold text-indigo-600">
                    {formatCurrency(summaryTotal)}
                  </span>
                </div>
              </div>

              {/* Ticket Perforation Divider */}
              <div className="ticket-divider my-6" />

              {!reservation ? (
                <button
                  type="button"
                  disabled={selectedSeatIds.length === 0 || reserveMutation.isPending}
                  onClick={() => {
                    if (!isAuthenticated) {
                      if (sessionId && selectedSeatIds.length > 0) {
                        window.sessionStorage.setItem(
                          `pending-seats:${sessionId}`,
                          JSON.stringify(selectedSeatIds),
                        );
                      }
                      navigate('/login', { state: { from: location } });
                      return;
                    }
                    reserveMutation.mutate();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Ticket className="h-4 w-4" />
                  {reserveMutation.isPending
                    ? 'Koltuklar Kilitleniyor...'
                    : isAuthenticated
                      ? 'Seçili Koltukları Rezerve Et'
                      : 'Rezervasyon İçin Giriş Yap'}
                </button>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={completePaymentMutation.isPending || countdown?.expired}
                    onClick={() => completePaymentMutation.mutate()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CreditCard className="h-4 w-4" />
                    {completePaymentMutation.isPending ? 'Ödeme İşleniyor...' : 'Ödemeyi Tamamla'}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={extendMutation.isPending || countdown?.expired}
                      onClick={() => extendMutation.mutate()}
                      className="rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50"
                    >
                      Süreyi Uzat (+5 dk)
                    </button>
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate()}
                      className="rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                    >
                      İptal Et
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={failPaymentMutation.isPending || countdown?.expired}
                    onClick={() => failPaymentMutation.mutate()}
                    className="w-full pt-1 text-center text-[11px] font-medium text-slate-400 underline-offset-2 hover:text-rose-600 hover:underline disabled:opacity-50"
                  >
                    Başarısız Ödeme Simüle Et (Test)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}