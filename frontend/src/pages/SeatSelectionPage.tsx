import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { eventsApi, paymentsApi, reservationsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { useSeatHub } from '../hooks/useSeatHub';
import { useAuthStore } from '../store/authStore';
import { ErrorState, PageSkeleton } from '../components/States';
import { ConfirmModal } from '../components/ConfirmModal';
import { translateSeatCategory } from '../utils/labels';
import type {
  CreatePaymentCardInput,
  PaymentDetailDto,
  ReservationResponse,
  SeatAvailabilityItemDto,
  SeatLockedPayload,
  SeatSoldPayload,
} from '../types/api';

const MAX_SEATS = 6;

function formatCardNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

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
    'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333] hover:border-[#137333]';

  if (isSelected || isMyReserved) {
    fillClass = 'border-[#1A73E8] bg-[#1A73E8] text-white';
  } else if (seat.status === 'Sold' || seat.status === 'Inactive') {
    fillClass = 'border-[#DADCE0] bg-[#F1F3F4] text-[#9AA0A6] cursor-not-allowed';
  } else if (isLockedByOther) {
    fillClass =
      'border-dashed border-[#FDD663] bg-[#FEF7E0] text-[#B06000] cursor-not-allowed';
  } else if (isVip) {
    fillClass =
      'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000] hover:border-[#B06000]';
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
      className={`relative flex h-9 w-9 items-center justify-center rounded-md border text-xs font-medium transition ${fillClass}`}
    >
      {isLockedByOther && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#B06000] text-white"
        >
          <Lock className="h-2 w-2" />
        </span>
      )}
      <span>{label}</span>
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
  const defaultTestExpiry = useMemo(() => {
    const futureYear = (new Date().getFullYear() + 3) % 100;
    return `12/${String(futureYear).padStart(2, '0')}`;
  }, []);
  const [cardHolderName, setCardHolderName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const restoredPendingRef = useRef(false);
  const loadedResumeIdRef = useRef<string | null>(null);
  const warnedReservationIdRef = useRef<string | null>(null);
  const syncingExpiryIdRef = useRef<string | null>(null);
  const [isSyncingExpiry, setIsSyncingExpiry] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  const resumeReservationId = searchParams.get('reservationId');

  const clearResumeParam = useCallback(() => {
    if (!searchParams.has('reservationId')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('reservationId');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const availabilityQuery = useQuery({
    queryKey: ['seat-availability', sessionId, isAuthenticated],
    queryFn: () => eventsApi.getSeatAvailability(sessionId!),
    enabled: Boolean(sessionId),
  });

  const currentUserActiveSeatCount = availabilityQuery.data?.currentUserActiveSeatCount ?? 0;
  const remainingSeatAllowance = Math.max(0, MAX_SEATS - currentUserActiveSeatCount);
  const hasReachedSeatLimit = isAuthenticated && !reservation && remainingSeatAllowance === 0;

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
        .slice(0, remainingSeatAllowance);

      if (validIds.length > 0) {
        setSelectedSeatIds(validIds);
      }
      if (validIds.length < savedIds.length) {
        setAlertMessage('Giriş sırasında seçtiğiniz bazı koltuklar başka kullanıcılar tarafından alındı; hâlâ müsait olanlar seçili bırakıldı.');
      }
    } catch {
      // Gecersiz storage verisini yoksay
    }
  }, [sessionId, isAuthenticated, availabilityQuery.data, remainingSeatAllowance]);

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

  const handleSeatReleased = useCallback(() => {
    refetchAvailability();
  }, [refetchAvailability]);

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

  const fillTestCard = (preset: 'approved' | 'declined') => {
    setAlertMessage(null);
    setCardHolderName('Test Kullanıcı');
    setCardExpiry(defaultTestExpiry);
    if (preset === 'approved') {
      setCardNumber('4242 4242 4242 4242');
      setCardCvc('424');
    } else {
      setCardNumber('4000 0000 0000 0002');
      setCardCvc('002');
    }
  };

  const testPaymentMutation = useMutation({
    mutationFn: async (card: CreatePaymentCardInput) => {
      if (!reservation) throw new Error('Aktif rezervasyon bulunamadı.');
      const payKey = `pay-${reservation.reservationId}-${Date.now()}`;
      const payment = await paymentsApi.create(
        reservation.reservationId,
        'StripeTest',
        payKey,
        card,
      );
      try {
        return await paymentsApi.complete(payment.paymentId);
      } catch (completeErr) {
        const latestRes = await reservationsApi
          .getById(reservation.reservationId)
          .catch(() => null);
        if (!latestRes || latestRes.status !== 'Pending') {
          setReservation(null);
          clearResumeParam();
          refetchAvailability();
          queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
          queryClient.invalidateQueries({ queryKey: ['notifications'] });
          queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
        }
        throw completeErr;
      }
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
      setCancelConfirmOpen(false);
      setReservation(null);
      clearResumeParam();
      setAlertMessage(null);
      refetchAvailability();
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
    },
    onError: (err) => {
      setCancelConfirmOpen(false);
      setAlertMessage(extractProblemMessage(err));
    },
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
      if (remainingSeatAllowance <= 0) {
        setAlertMessage('Bu seans için 6 koltuk sınırına ulaştınız.');
        return prev;
      }
      if (prev.length >= remainingSeatAllowance) {
        setAlertMessage(
          remainingSeatAllowance < MAX_SEATS
            ? `Bu seans için kalan koltuk hakkınız: ${remainingSeatAllowance} / ${MAX_SEATS}.`
            : `Tek seferde en fazla ${MAX_SEATS} koltuk seçebilirsiniz.`,
        );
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
  const remainingSeconds = reservation
    ? Math.max(0, Math.floor((new Date(reservation.expiresAt).getTime() - nowMs) / 1000))
    : null;
  const isExpiringSoon = remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 120;
  const summaryTotal = reservation
    ? reservation.totalPrice
    : selectedSeats.reduce((acc, s) => acc + s.price, 0);

  return (
    <div className="space-y-4 pb-8">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#E8F0FE] text-[#1A73E8]">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#202124]">{data.eventTitle}</h1>
            <p className="text-xs text-[#5F6368]">
              {data.hallName} •{' '}
              {new Date(data.startTime).toLocaleString('tr-TR', {
                dateStyle: 'long',
                timeStyle: 'short',
              })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            data-testid="signalr-status"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              hubStatus === 'connected'
                ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
                : hubStatus === 'connecting' || hubStatus === 'reconnecting'
                  ? 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000]'
                  : 'border-[#DADCE0] bg-[#F1F3F4] text-[#5F6368]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                hubStatus === 'connected'
                  ? 'bg-[#137333]'
                  : hubStatus === 'connecting' || hubStatus === 'reconnecting'
                    ? 'bg-[#B06000]'
                    : 'bg-[#5F6368]'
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
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DADCE0] bg-white px-2.5 py-1 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Yenile
          </button>
        </div>
      </div>

      {isExpiringSoon && (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-2.5 text-xs font-medium text-[#C5221F]">
          <Clock className="h-4 w-4 shrink-0" />
          <span>Rezervasyon sürenizin dolmasına 2 dakikadan az kaldı. Ödemeyi tamamlayın veya süreyi uzatın.</span>
        </div>
      )}

      {isSyncingExpiry && (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#FEEFC3] bg-[#FEF7E0] px-3.5 py-2.5 text-xs font-medium text-[#B06000]">
          <Clock className="h-4 w-4 shrink-0" />
          <span>Rezervasyon süresi doldu. Koltuk kilidi sunucuda güncelleniyor...</span>
        </div>
      )}

      {alertMessage && (
        <div className="flex items-center gap-2.5 rounded-lg border border-[#FEEFC3] bg-[#FEF7E0] px-3.5 py-2.5 text-xs font-medium text-[#B06000]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{alertMessage}</span>
        </div>
      )}

      {completedPayment ? (
        <div className="mx-auto max-w-xl rounded-lg border border-[#DADCE0] bg-white p-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#E6F4EA] text-[#137333]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-xl font-semibold text-[#202124]">Biletleriniz Hazır!</h2>
          <p className="mt-1 text-xs text-[#5F6368]">
            Ödemeniz başarıyla tamamlandı. QR biletleriniz hesabınıza tanımlandı.
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded bg-[#F1F3F4] px-2.5 py-1 font-mono text-xs text-[#5F6368]">
            <span>{completedPayment.providerName}</span>
            <span>•</span>
            <span>{completedPayment.providerReference}</span>
          </p>

          <div className="mt-4 space-y-2 text-left">
            {completedPayment.tickets.map((t) => (
              <div
                key={t.ticketId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2 font-medium text-[#202124]">
                  <Ticket className="h-4 w-4 text-[#1A73E8]" />
                  <span>
                    Sıra {t.rowNumber} - Koltuk {t.seatNumber}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-medium text-[#1A73E8]">
                    {t.ticketCode}
                  </span>
                  <Link
                    to={`/tickets/verify/${encodeURIComponent(t.ticketCode)}`}
                    className="text-xs font-medium text-[#137333] hover:underline"
                  >
                    Doğrula
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex justify-center gap-2.5">
            <Link
              to="/my-tickets"
              className="rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0]"
            >
              QR Biletlerimi Aç
            </Link>
            <Link
              to="/"
              className="rounded-md border border-[#DADCE0] bg-white px-4 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
            >
              Etkinliklere Dön
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Stage + Seat Map */}
          <div className="rounded-lg border border-[#DADCE0] bg-white p-4 lg:col-span-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#202124]">Koltuk Planı</h2>
              <span
                data-testid="seat-quota-badge"
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  remainingSeatAllowance === 0
                    ? 'bg-[#FCE8E6] text-[#C5221F]'
                    : 'bg-[#E8F0FE] text-[#1A73E8]'
                }`}
              >
                Bu seans için kalan koltuk hakkınız: {remainingSeatAllowance} / {MAX_SEATS}
              </span>
            </div>

            <div className="mx-auto mb-5 max-w-md rounded-md border border-[#DADCE0] bg-[#F8F9FA] py-1.5 text-center text-[11px] font-semibold tracking-[0.2em] text-[#5F6368]">
              SAHNE
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="mx-auto flex min-w-max flex-col items-center gap-2.5">
                {rows.map((row) => (
                  <div key={row.rowNumber} className="flex items-center gap-3">
                    <div className="flex w-14 justify-end">
                      {row.isVipRow ? (
                        <span className="rounded bg-[#FEF7E0] px-2 py-0.5 text-[11px] font-medium text-[#B06000]">
                          {row.rowNumber} VIP
                        </span>
                      ) : (
                        <span className="pr-1.5 text-xs font-medium text-[#5F6368]">
                          {row.rowNumber}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {row.seats.map((seat) => {
                        const isSelected = selectedSeatIds.includes(seat.seatId);
                        const isMyReserved = reservedSeatIds.has(seat.seatId);
                        const isQuotaBlocked =
                          !isSelected &&
                          (remainingSeatAllowance <= 0 ||
                            selectedSeatIds.length >= remainingSeatAllowance);
                        const isDisabled =
                          Boolean(reservation) ||
                          (seat.status !== 'Available' && !isSelected) ||
                          isQuotaBlocked;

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

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 border-t border-[#E8EAED] pt-3 text-xs text-[#5F6368]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs border border-[#CEEAD6] bg-[#E6F4EA]" />
                Boş ({data.availableCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs border border-[#FEEFC3] bg-[#FEF7E0]" />
                VIP
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs bg-[#1A73E8]" />
                Seçili ({reservation ? reservation.items.length : selectedSeatIds.length})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs border border-dashed border-[#FDD663] bg-[#FEF7E0]" />
                Kilitli ({data.lockedCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-xs border border-[#DADCE0] bg-[#F1F3F4]" />
                Satıldı ({data.soldCount + data.inactiveCount})
              </span>
            </div>
          </div>

          {/* Right: Compact Reservation & Payment Summary */}
          <div className="lg:col-span-4">
            <div className="sticky top-18 rounded-lg border border-[#DADCE0] bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#202124]">Rezervasyon Özeti</h2>
                {countdown && (
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${
                      countdown.expired
                        ? 'bg-[#FCE8E6] text-[#C5221F]'
                        : 'bg-[#E8F0FE] text-[#1A73E8]'
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {countdown.text}
                  </span>
                )}
              </div>

              <div className="mt-2.5 border-b border-[#E8EAED] pb-2.5">
                <p className="text-xs font-semibold text-[#202124]">{data.eventTitle}</p>
                <p className="text-xs text-[#5F6368]">
                  {data.hallName} •{' '}
                  {new Date(data.startTime).toLocaleString('tr-TR', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </p>
              </div>

              <div className="mt-3 space-y-1.5">
                {reservation ? (
                  reservation.items.map((item) => (
                    <div
                      key={item.seatId}
                      className="flex items-center justify-between text-xs text-[#202124]"
                    >
                      <span>
                        Sıra {item.rowNumber} - Koltuk {item.seatNumber} ({translateSeatCategory(item.category)})
                      </span>
                      <span className="font-medium">{formatCurrency(item.price)}</span>
                    </div>
                  ))
                ) : selectedSeats.length > 0 ? (
                  selectedSeats.map((seat) => (
                    <div
                      key={seat.seatId}
                      className="flex items-center justify-between text-xs text-[#202124]"
                    >
                      <span>
                        Sıra {seat.rowNumber} - Koltuk {seat.seatNumber} ({translateSeatCategory(seat.category)})
                      </span>
                      <span className="font-medium">{formatCurrency(seat.price)}</span>
                    </div>
                  ))
                ) : (
                  <p className="rounded-md bg-[#F8F9FA] px-3 py-3 text-center text-xs text-[#5F6368]">
                    Devam etmek için soldaki plandan koltuk seçin.
                  </p>
                )}
              </div>

              <div className="mt-3 space-y-1 border-t border-[#E8EAED] pt-3 text-xs">
                <div className="flex justify-between text-[#5F6368]">
                  <span>Koltuk Bedeli</span>
                  <span className="text-[#202124]">{formatCurrency(summaryTotal)}</span>
                </div>
                <div className="flex justify-between text-[#5F6368]">
                  <span>Hizmet Bedeli</span>
                  <span className="text-[#202124]">{formatCurrency(0)}</span>
                </div>
                <div className="flex items-baseline justify-between pt-1.5">
                  <span className="text-sm font-semibold text-[#202124]">Toplam Tutar</span>
                  <span className="text-base font-semibold text-[#1A73E8]">
                    {formatCurrency(summaryTotal)}
                  </span>
                </div>
              </div>

              <div className="ticket-divider my-4" />

              {!reservation ? (
                <div className="space-y-2">
                  {hasReachedSeatLimit && (
                    <div
                      role="alert"
                      className="rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-2 text-xs font-medium text-[#C5221F]"
                    >
                      Bu seans için 6 koltuk sınırına ulaştınız.
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={
                      selectedSeatIds.length === 0 ||
                      reserveMutation.isPending ||
                      hasReachedSeatLimit
                    }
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
                    className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557B0] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Ticket className="h-4 w-4" />
                    {reserveMutation.isPending
                      ? 'Koltuklar Kilitleniyor...'
                      : isAuthenticated
                        ? 'Seçili Koltukları Rezerve Et'
                        : 'Rezervasyon İçin Giriş Yap'}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2 rounded-md border border-[#D2E3FC] bg-[#E8F0FE] px-3 py-2 text-xs text-[#202124]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1A73E8]" />
                    <div>
                      <p className="font-medium text-[#1A73E8]">Test / Sandbox Ödeme Ortamı</p>
                      <p className="text-[11px] text-[#5F6368]">
                        Ücretsiz simülasyon modudur; gerçek kartlardan ücret çekilmez.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={testPaymentMutation.isPending || countdown?.expired}
                      onClick={() => fillTestCard('approved')}
                      className="rounded-md border border-[#CEEAD6] bg-[#E6F4EA] px-2 py-1.5 text-[11px] font-medium text-[#137333] hover:bg-[#CEEAD6]/60 disabled:opacity-50"
                    >
                      Başarılı Test Kartı (4242...)
                    </button>
                    <button
                      type="button"
                      disabled={testPaymentMutation.isPending || countdown?.expired}
                      onClick={() => fillTestCard('declined')}
                      className="rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-2 py-1.5 text-[11px] font-medium text-[#C5221F] hover:bg-[#FAD2CF]/60 disabled:opacity-50"
                    >
                      Reddedilen Test Kartı
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setAlertMessage(null);
                      testPaymentMutation.mutate({
                        cardHolderName: cardHolderName.trim(),
                        cardNumber: cardNumber.trim(),
                        expiry: cardExpiry.trim(),
                        cvc: cardCvc.trim(),
                      });
                    }}
                    className="space-y-2"
                  >
                    <div>
                      <label
                        htmlFor="cardHolderName"
                        className="block text-[11px] font-medium text-[#5F6368]"
                      >
                        Kart Üzerindeki İsim
                      </label>
                      <input
                        id="cardHolderName"
                        type="text"
                        required
                        autoComplete="off"
                        value={cardHolderName}
                        onChange={(e) => setCardHolderName(e.target.value)}
                        placeholder="Ad Soyad"
                        className="mt-1 w-full rounded-md border border-[#DADCE0] px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cardNumber"
                        className="block text-[11px] font-medium text-[#5F6368]"
                      >
                        Kart Numarası (16 Hane)
                      </label>
                      <input
                        id="cardNumber"
                        type="text"
                        inputMode="numeric"
                        required
                        autoComplete="off"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                        placeholder="4242 4242 4242 4242"
                        maxLength={19}
                        className="mt-1 w-full rounded-md border border-[#DADCE0] px-2.5 py-1.5 font-mono text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="cardExpiry"
                          className="block text-[11px] font-medium text-[#5F6368]"
                        >
                          AA/YY
                        </label>
                        <input
                          id="cardExpiry"
                          type="text"
                          inputMode="numeric"
                          required
                          autoComplete="off"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                          placeholder={defaultTestExpiry}
                          maxLength={5}
                          className="mt-1 w-full rounded-md border border-[#DADCE0] px-2.5 py-1.5 font-mono text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="cardCvc"
                          className="block text-[11px] font-medium text-[#5F6368]"
                        >
                          CVC
                        </label>
                        <input
                          id="cardCvc"
                          type="text"
                          inputMode="numeric"
                          required
                          autoComplete="off"
                          value={cardCvc}
                          onChange={(e) =>
                            setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="424"
                          maxLength={4}
                          className="mt-1 w-full rounded-md border border-[#DADCE0] px-2.5 py-1.5 font-mono text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={testPaymentMutation.isPending || countdown?.expired}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557B0] disabled:opacity-50"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      {testPaymentMutation.isPending
                        ? 'Test Ödemesi İşleniyor...'
                        : 'Test Ödemesini Tamamla'}
                    </button>
                  </form>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={extendMutation.isPending || countdown?.expired}
                      onClick={() => extendMutation.mutate()}
                      className="rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA] disabled:opacity-50"
                    >
                      Süreyi Uzat (+5 dk)
                    </button>
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => setCancelConfirmOpen(true)}
                      className="rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#C5221F] hover:bg-[#FCE8E6] disabled:opacity-50"
                    >
                      İptal Et
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={cancelConfirmOpen && Boolean(reservation)}
        title="Rezervasyonu İptal Et"
        description="Rezervasyonu iptal etmek istediğinize emin misiniz? Seçili koltuklar serbest bırakılacak."
        confirmLabel="İptal Et"
        variant="danger"
        loading={cancelMutation.isPending}
        onConfirm={() => cancelMutation.mutate()}
        onCancel={() => setCancelConfirmOpen(false)}
      />
    </div>
  );
}
