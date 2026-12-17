import { useEffect, useRef, useState } from 'react';
import { translateStatus } from '../utils/labels';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Bell, CheckCheck, Download, Heart, Maximize2, RotateCcw, Ticket, Trash2, X } from 'lucide-react';
import {
  favoritesApi,
  notificationsApi,
  paymentsApi,
  reportsApi,
  reservationsApi,
  ticketsApi,
} from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { EmptyState, ErrorState, PageSkeleton } from '../components/States';
import { ConfirmModal } from '../components/ConfirmModal';
import type { MyTicketDto } from '../types/api';

export function MyTicketsPage() {
  const queryClient = useQueryClient();
  const [selectedQrTicket, setSelectedQrTicket] = useState<MyTicketDto | null>(null);
  const [refundTarget, setRefundTarget] = useState<MyTicketDto | null>(null);
  const [refundFeedback, setRefundFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: ticketsApi.myTickets,
  });

  const refundMutation = useMutation({
    mutationFn: (paymentId: string) => paymentsApi.refund(paymentId),
    onSuccess: () => {
      setRefundTarget(null);
      setRefundFeedback({
        type: 'success',
        message: 'Bilet iadesi başarıyla tamamlandı. Koltuk tekrar satışa açıldı.',
      });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
    },
    onError: (err) => {
      setRefundTarget(null);
      setRefundFeedback({
        type: 'error',
        message: extractProblemMessage(err, 'İade işlemi gerçekleştirilemedi.'),
      });
    },
  });

  const handleRefund = (ticket: MyTicketDto) => {
    if (!ticket.paymentId) return;
    setRefundTarget(ticket);
  };

  const confirmRefund = () => {
    if (!refundTarget?.paymentId) return;
    setRefundFeedback(null);
    refundMutation.mutate(refundTarget.paymentId);
  };

  if (isLoading) return <PageSkeleton />;
  if (isError) return <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#202124]">Biletlerim</h1>

      {refundFeedback && (
        <div
          role="alert"
          className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            refundFeedback.type === 'success'
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
              : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
          }`}
        >
          {refundFeedback.message}
        </div>
      )}

      {data.length === 0 ? (
        <EmptyState
          title="Henüz biletiniz yok"
          description="Etkinliklere göz atıp koltuk seçerek ilk biletinizi oluşturabilirsiniz."
          action={
            <Link
              to="/"
              className="rounded-md bg-[#1A73E8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1557B0]"
            >
              Etkinlikleri Keşfet
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {data.map((ticket) => {
            const qrValue = `${window.location.origin}/tickets/verify/${encodeURIComponent(ticket.ticketCode)}`;
            const canRefund =
              ticket.status === 'Active' &&
              Boolean(ticket.paymentId) &&
              new Date(ticket.sessionStartTime) > new Date();

            return (
              <div
                key={ticket.ticketId}
                className="flex flex-col justify-between rounded-lg border border-[#DADCE0] bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                        ticket.status === 'Active'
                          ? 'bg-[#E6F4EA] text-[#137333]'
                          : ticket.status === 'Refunded'
                            ? 'bg-[#FEF7E0] text-[#B06000]'
                            : 'bg-[#F1F3F4] text-[#5F6368]'
                      }`}
                    >
                      <Ticket className="h-3 w-3" />
                      {translateStatus(ticket.status)}
                    </span>
                    <h2 className="mt-1.5 text-base font-semibold text-[#202124]">{ticket.eventTitle}</h2>
                    <p className="text-xs text-[#5F6368]">
                      {ticket.venueName} — {ticket.hallName}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5F6368]">
                      {new Date(ticket.sessionStartTime).toLocaleString('tr-TR', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedQrTicket(ticket)}
                    title="QR Kodu Büyüt"
                    className="flex shrink-0 flex-col items-center rounded-md border border-[#DADCE0] bg-white p-1.5 transition hover:border-[#1A73E8]"
                  >
                    <QRCodeSVG value={qrValue} size={68} level="M" />
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#1A73E8]">
                      <Maximize2 className="h-2.5 w-2.5" />
                      Büyüt
                    </span>
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#E8EAED] pt-2.5 text-xs">
                  <span className="font-medium text-[#202124]">
                    Sıra {ticket.rowNumber} &bull; Koltuk {ticket.seatNumber}
                  </span>
                  <span className="text-sm font-semibold text-[#1A73E8]">
                    {ticket.finalPrice.toLocaleString('tr-TR', {
                      style: 'currency',
                      currency: 'TRY',
                    })}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="rounded bg-[#F8F9FA] px-2.5 py-1 font-mono text-xs text-[#5F6368]">
                    Kod: {ticket.ticketCode}
                  </p>
                  {canRefund && (
                    <button
                      type="button"
                      disabled={refundMutation.isPending}
                      onClick={() => handleRefund(ticket)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-2.5 py-1 text-xs font-medium text-[#C5221F] hover:bg-[#FAD2CF]/60 disabled:opacity-60"
                    >
                      <RotateCcw className="h-3 w-3" />
                      İade Et
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(refundTarget)}
        title="Bilet İadesini Onayla"
        description={
          refundTarget
            ? `"${refundTarget.eventTitle}" (Sıra ${refundTarget.rowNumber} - Koltuk ${refundTarget.seatNumber}) biletini iade etmek istediğinize emin misiniz? Aynı ödemeye bağlı tüm biletler iade edilir ve koltuklar tekrar satışa açılır.`
            : ''
        }
        confirmLabel="İade Et"
        variant="danger"
        loading={refundMutation.isPending}
        onConfirm={confirmRefund}
        onCancel={() => setRefundTarget(null)}
      />

      {selectedQrTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setSelectedQrTicket(null)}
        >
          <div
            className="w-full max-w-sm rounded-lg border border-[#DADCE0] bg-white p-5 text-center shadow-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#202124]">Bilet QR Kodu</h2>
                <span
                  className={`rounded px-2 py-0.5 text-xs font-medium ${
                    selectedQrTicket.status === 'Active'
                      ? 'bg-[#E6F4EA] text-[#137333]'
                      : selectedQrTicket.status === 'Refunded'
                        ? 'bg-[#FEF7E0] text-[#B06000]'
                        : 'bg-[#FCE8E6] text-[#C5221F]'
                  }`}
                >
                  {translateStatus(selectedQrTicket.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQrTicket(null)}
                aria-label="Kapat"
                className="rounded-md p-1 text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-sm font-semibold text-[#202124]">{selectedQrTicket.eventTitle}</p>
            <p className="text-xs text-[#5F6368]">
              {selectedQrTicket.venueName} — {selectedQrTicket.hallName}
            </p>
            <p className="mt-0.5 text-xs text-[#5F6368]">
              {new Date(selectedQrTicket.sessionStartTime).toLocaleString('tr-TR', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
            <p className="mt-1 text-xs font-medium text-[#1A73E8]">
              Sıra {selectedQrTicket.rowNumber} &bull; Koltuk {selectedQrTicket.seatNumber}
            </p>

            {selectedQrTicket.status !== 'Active' && (
              <div className="mt-2.5 rounded-md border border-[#FEEFC3] bg-[#FEF7E0] px-3 py-2 text-xs font-medium text-[#B06000]">
                {selectedQrTicket.status === 'Used'
                  ? 'Bu bilet kapıda kullanılmıştır; tekrar girişte geçerli değildir.'
                  : selectedQrTicket.status === 'Refunded'
                    ? 'Bu bilet iade edilmiştir ve artık geçerli değildir.'
                    : 'Bu bilet şu an aktif değildir.'}
              </div>
            )}

            <div
              className={`my-3.5 flex justify-center rounded-md border border-[#DADCE0] bg-white p-3.5 ${
                selectedQrTicket.status !== 'Active' ? 'opacity-50' : ''
              }`}
            >
              <QRCodeSVG
                value={`${window.location.origin}/tickets/verify/${encodeURIComponent(selectedQrTicket.ticketCode)}`}
                size={200}
                level="M"
              />
            </div>
            <p className="rounded bg-[#F8F9FA] px-3 py-1.5 font-mono text-xs font-medium text-[#202124]">
              {selectedQrTicket.ticketCode}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function MyReservationsPage() {
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const syncedExpiredIdsRef = useRef<Set<string>>(new Set());

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-reservations'],
    queryFn: reservationsApi.myReservations,
    refetchInterval: (query) => {
      const list = query.state.data;
      return Array.isArray(list) && list.some((r) => r.status === 'Pending') ? 5_000 : false;
    },
  });

  const hasPending = data.some((r) => r.status === 'Pending');

  useEffect(() => {
    if (!hasPending) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasPending]);

  useEffect(() => {
    const newlyExpired = data.filter(
      (r) =>
        r.status === 'Pending' &&
        new Date(r.expiresAt).getTime() <= nowMs &&
        !syncedExpiredIdsRef.current.has(r.reservationId),
    );
    if (newlyExpired.length === 0) return;

    newlyExpired.forEach((r) => syncedExpiredIdsRef.current.add(r.reservationId));

    void Promise.allSettled(
      newlyExpired.map((r) => reservationsApi.syncExpiry(r.reservationId)),
    ).then(() => {
      queryClient.invalidateQueries({ queryKey: ['my-reservations'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
    });
  }, [data, nowMs, queryClient]);

  const cancelMutation = useMutation({
    mutationFn: reservationsApi.cancel,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-reservations'] }),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) return <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#202124]">Rezervasyonlarım</h1>
      {data.length === 0 ? (
        <EmptyState
          title="Rezervasyon bulunamadı"
          description="Koltuk seçtiğinizde aktif ve geçmiş rezervasyonlarınız burada listelenir."
        />
      ) : (
        <div className="space-y-2.5">
          {data.map((res) => {
            const isExpiredLocally =
              res.status === 'Pending' && new Date(res.expiresAt).getTime() <= nowMs;
            const displayStatus = isExpiredLocally ? 'Expired' : res.status;
            const isActivePending = res.status === 'Pending' && !isExpiredLocally;

            return (
              <div
                key={res.reservationId}
                className="flex flex-col justify-between gap-3 rounded-lg border border-[#DADCE0] bg-white p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-[#202124]">{res.eventTitle}</h2>
                    <span className="rounded bg-[#F1F3F4] px-2 py-0.5 text-[11px] font-medium text-[#5F6368]">
                      {translateStatus(displayStatus)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#5F6368]">
                    Koltuklar: {res.items.map((i) => `${i.rowNumber}${i.seatNumber}`).join(', ')}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5F6368]">
                    Son Geçerlilik: {new Date(res.expiresAt).toLocaleString('tr-TR')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold text-[#1A73E8]">
                    {res.totalPrice.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                  </span>
                  {isActivePending && (
                    <Link
                      to={`/sessions/${res.sessionId}/seats?reservationId=${res.reservationId}`}
                      className="rounded-md bg-[#1A73E8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1557B0]"
                    >
                      Ödemeye Devam Et
                    </Link>
                  )}
                  {isActivePending && (
                    <button
                      type="button"
                      onClick={() => cancelMutation.mutate(res.reservationId)}
                      className="rounded-md border border-[#FAD2CF] px-3 py-1.5 text-xs font-medium text-[#C5221F] hover:bg-[#FCE8E6]"
                    >
                      İptal Et
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FavoritesPage() {
  const queryClient = useQueryClient();
  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['favorites'],
    queryFn: favoritesApi.list,
  });

  const removeMutation = useMutation({
    mutationFn: favoritesApi.remove,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['favorites'] }),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) return <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-[#202124]">Favori Etkinliklerim</h1>
      {data.length === 0 ? (
        <EmptyState
          title="Favori listeniz boş"
          description="Beğendiğiniz etkinlikleri favorilere ekleyerek kolayca takip edebilirsiniz."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((fav) => (
            <div
              key={fav.eventId}
              className="flex flex-col justify-between rounded-lg border border-[#DADCE0] bg-white p-4"
            >
              <div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C5221F]">
                  <Heart className="h-3.5 w-3.5 fill-current" />
                  {fav.category}
                </span>
                <h2 className="mt-1.5 text-sm font-semibold text-[#202124]">{fav.title}</h2>
                <p className="mt-0.5 text-xs text-[#5F6368]">Durum: {translateStatus(fav.status)}</p>
              </div>
              <div className="mt-3.5 flex items-center justify-between gap-2">
                <Link
                  to={`/events/${fav.eventId}`}
                  className="flex-1 rounded-md bg-[#1A73E8] py-1.5 text-center text-xs font-medium text-white hover:bg-[#1557B0]"
                >
                  Etkinliğe Git
                </Link>
                <button
                  type="button"
                  onClick={() => removeMutation.mutate(fav.eventId)}
                  aria-label="Favorilerden çıkar"
                  className="rounded-md border border-[#DADCE0] p-1.5 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [downloadingFile, setDownloadingFile] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
  });

  const markReadMutation = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['unread-notifications'] });
    },
  });

  const handleDownloadCsv = async (fileName: string) => {
    setDownloadError(null);
    setDownloadingFile(fileName);
    try {
      const blob = await reportsApi.downloadExport(fileName);
      if (!blob || blob.size === 0) {
        throw new Error('Empty export file');
      }
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const msg =
        status === 404
          ? 'Bu eski rapor dosyası sunucuda bulunamadı (sunucu yeniden başladığında geçici dosyalar temizlenir). Organizatör panelinden yeni bir CSV raporu oluşturabilirsiniz.'
          : extractProblemMessage(err, 'Rapor dosyası indirilemedi.');
      setDownloadError(msg);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setDownloadingFile(null);
    }
  };

  if (isLoading) return <PageSkeleton />;
  if (isError) return <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-[#202124]">Bildirimler</h1>
        {data.some((n) => !n.isRead) && (
          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DADCE0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[#1A73E8]" />
            Tümünü Okundu İşaretle
          </button>
        )}
      </div>

      {downloadError && (
        <div role="alert" className="rounded-lg border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-2.5 text-xs font-medium text-[#C5221F]">
          {downloadError}
        </div>
      )}

      {data.length === 0 ? (
        <EmptyState
          title="Bildiriminiz yok"
          description="Rezervasyon, ödeme ve etkinlik güncellemeleri burada görünecektir."
        />
      ) : (
        <div className="space-y-2">
          {data.map((n) => {
            const csvMatch = n.message.match(/([a-zA-Z0-9_-]+\.csv)/i);
            const csvFileName = csvMatch ? csvMatch[1] : null;

            return (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 ${
                  n.isRead ? 'border-[#DADCE0] bg-white' : 'border-[#D2E3FC] bg-[#E8F0FE]/60'
                }`}
              >
                <div className="flex gap-2.5">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#1A73E8]" />
                  <div>
                    <h2 className="text-sm font-medium text-[#202124]">{n.title}</h2>
                    <p className="mt-0.5 text-xs text-[#5F6368]">{n.message}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                      <p className="text-[11px] text-[#5F6368]">
                        {new Date(n.createdAt).toLocaleString('tr-TR')}
                      </p>
                      {csvFileName && (
                        <button
                          type="button"
                          disabled={downloadingFile === csvFileName}
                          onClick={() => void handleDownloadCsv(csvFileName)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#137333] px-2.5 py-1 text-[11px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <Download className="h-3 w-3" />
                          {downloadingFile === csvFileName ? 'İndiriliyor...' : 'CSV İndir'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markReadMutation.mutate(n.id)}
                    className="shrink-0 rounded-md border border-[#DADCE0] bg-white px-2.5 py-1 text-xs font-medium text-[#1A73E8] hover:bg-[#F8F9FA]"
                  >
                    Okundu
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
