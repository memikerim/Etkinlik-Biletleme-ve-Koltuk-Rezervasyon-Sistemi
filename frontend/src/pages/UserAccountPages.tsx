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
import type { MyTicketDto } from '../types/api';

export function MyTicketsPage() {
  const queryClient = useQueryClient();
  const [selectedQrTicket, setSelectedQrTicket] = useState<MyTicketDto | null>(null);
  const [refundFeedback, setRefundFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: ticketsApi.myTickets,
  });

  const refundMutation = useMutation({
    mutationFn: (paymentId: string) => paymentsApi.refund(paymentId),
    onSuccess: () => {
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
      setRefundFeedback({
        type: 'error',
        message: extractProblemMessage(err, 'İade işlemi gerçekleştirilemedi.'),
      });
    },
  });

  const handleRefund = (ticket: MyTicketDto) => {
    if (!ticket.paymentId) return;
    const confirmed = window.confirm(
      `"${ticket.eventTitle}" (Sıra ${ticket.rowNumber} - Koltuk ${ticket.seatNumber}) biletini iade etmek istediğinize emin misiniz? Aynı ödemeye bağlı tüm biletler iade edilir.`,
    );
    if (!confirmed) return;
    setRefundFeedback(null);
    refundMutation.mutate(ticket.paymentId);
  };

  if (isLoading) return <PageSkeleton />;
  if (isError) return <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Biletlerim</h1>

      {refundFeedback && (
        <div
          role="alert"
          className={`rounded-xl border p-4 text-sm font-medium ${
            refundFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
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
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Etkinlikleri Keşfet
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.map((ticket) => {
            const qrValue = `${window.location.origin}/tickets/verify/${encodeURIComponent(ticket.ticketCode)}`;
            const canRefund =
              ticket.status === 'Active' &&
              Boolean(ticket.paymentId) &&
              new Date(ticket.sessionStartTime) > new Date();

            return (
              <div
                key={ticket.ticketId}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        ticket.status === 'Active'
                          ? 'bg-indigo-50 text-indigo-700'
                          : ticket.status === 'Refunded'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      {translateStatus(ticket.status)}
                    </span>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">{ticket.eventTitle}</h2>
                    <p className="text-xs text-slate-500">
                      {ticket.venueName} — {ticket.hallName}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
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
                    className="group relative flex shrink-0 flex-col items-center rounded-xl border border-slate-200 bg-white p-2 shadow-xs transition hover:border-indigo-300 hover:shadow-sm"
                  >
                    <QRCodeSVG value={qrValue} size={76} level="M" />
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600">
                      <Maximize2 className="h-3 w-3" />
                      Büyüt
                    </span>
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                  <span className="font-semibold text-slate-800">
                    Sıra {ticket.rowNumber} &bull; Koltuk {ticket.seatNumber}
                  </span>
                  <span className="font-bold text-indigo-600">
                    {ticket.finalPrice.toLocaleString('tr-TR', {
                      style: 'currency',
                      currency: 'TRY',
                    })}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-600">
                    Kod: {ticket.ticketCode}
                  </p>
                  {canRefund && (
                    <button
                      type="button"
                      disabled={refundMutation.isPending}
                      onClick={() => handleRefund(ticket)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      İade Et
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedQrTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSelectedQrTicket(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">Bilet QR Kodu</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    selectedQrTicket.status === 'Active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : selectedQrTicket.status === 'Refunded'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {translateStatus(selectedQrTicket.status)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQrTicket(null)}
                aria-label="Kapat"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 text-sm font-bold text-slate-900">{selectedQrTicket.eventTitle}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedQrTicket.venueName} — {selectedQrTicket.hallName}
            </p>
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              {new Date(selectedQrTicket.sessionStartTime).toLocaleString('tr-TR', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </p>
            <p className="mt-1 text-xs font-semibold text-indigo-700">
              Sıra {selectedQrTicket.rowNumber} &bull; Koltuk {selectedQrTicket.seatNumber}
            </p>

            {selectedQrTicket.status !== 'Active' && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                {selectedQrTicket.status === 'Used'
                  ? 'Bu bilet kapıda kullanılmıştır; tekrar girişte geçerli değildir.'
                  : selectedQrTicket.status === 'Refunded'
                    ? 'Bu bilet iade edilmiştir ve artık geçerli değildir.'
                    : 'Bu bilet şu an aktif değildir.'}
              </div>
            )}

            <div
              className={`my-4 flex justify-center rounded-xl border border-slate-200 bg-white p-4 ${
                selectedQrTicket.status !== 'Active' ? 'opacity-50' : ''
              }`}
            >
              <QRCodeSVG
                value={`${window.location.origin}/tickets/verify/${encodeURIComponent(selectedQrTicket.ticketCode)}`}
                size={220}
                level="M"
              />
            </div>
            <p className="rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs font-semibold text-slate-700">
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
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Rezervasyonlarım</h1>
      {data.length === 0 ? (
        <EmptyState
          title="Rezervasyon bulunamadı"
          description="Koltuk seçtiğinizde aktif ve geçmiş rezervasyonlarınız burada listelenir."
        />
      ) : (
        <div className="space-y-4">
          {data.map((res) => {
            const isExpiredLocally =
              res.status === 'Pending' && new Date(res.expiresAt).getTime() <= nowMs;
            const displayStatus = isExpiredLocally ? 'Expired' : res.status;
            const isActivePending = res.status === 'Pending' && !isExpiredLocally;

            return (
              <div
                key={res.reservationId}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-slate-900">{res.eventTitle}</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {translateStatus(displayStatus)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Koltuklar: {res.items.map((i) => `${i.rowNumber}${i.seatNumber}`).join(', ')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Son Geçerlilik: {new Date(res.expiresAt).toLocaleString('tr-TR')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-base font-bold text-indigo-600">
                    {res.totalPrice.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                  </span>
                  {isActivePending && (
                    <Link
                      to={`/sessions/${res.sessionId}/seats?reservationId=${res.reservationId}`}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Ödemeye Devam Et
                    </Link>
                  )}
                  {isActivePending && (
                    <button
                      type="button"
                      onClick={() => cancelMutation.mutate(res.reservationId)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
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
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Favori Etkinliklerim</h1>
      {data.length === 0 ? (
        <EmptyState
          title="Favori listeniz boş"
          description="Beğendiğiniz etkinlikleri favorilere ekleyerek kolayca takip edebilirsiniz."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((fav) => (
            <div
              key={fav.eventId}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                  <Heart className="h-3.5 w-3.5 fill-current" />
                  {fav.category}
                </span>
                <h2 className="mt-2 font-bold text-slate-900">{fav.title}</h2>
                <p className="mt-1 text-xs text-slate-500">Durum: {translateStatus(fav.status)}</p>
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <Link
                  to={`/events/${fav.eventId}`}
                  className="flex-1 rounded-lg bg-indigo-600 py-2 text-center text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Etkinliğe Git
                </Link>
                <button
                  type="button"
                  onClick={() => removeMutation.mutate(fav.eventId)}
                  aria-label="Favorilerden çıkar"
                  className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Bildirimler</h1>
        {data.some((n) => !n.isRead) && (
          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CheckCheck className="h-4 w-4" />
            Tümünü Okundu İşaretle
          </button>
        )}
      </div>

      {downloadError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">
          {downloadError}
        </div>
      )}

      {data.length === 0 ? (
        <EmptyState
          title="Bildiriminiz yok"
          description="Rezervasyon, ödeme ve etkinlik güncellemeleri burada görünecektir."
        />
      ) : (
        <div className="space-y-3">
          {data.map((n) => {
            const csvMatch = n.message.match(/([a-zA-Z0-9_-]+\.csv)/i);
            const csvFileName = csvMatch ? csvMatch[1] : null;

            return (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-indigo-200 bg-indigo-50/50'
                }`}
              >
                <div className="flex gap-3">
                  <Bell className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">{n.title}</h2>
                    <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <p className="text-xs text-slate-400">
                        {new Date(n.createdAt).toLocaleString('tr-TR')}
                      </p>
                      {csvFileName && (
                        <button
                          type="button"
                          disabled={downloadingFile === csvFileName}
                          onClick={() => void handleDownloadCsv(csvFileName)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5" />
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
                    className="shrink-0 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-indigo-600 shadow-xs hover:bg-indigo-50"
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