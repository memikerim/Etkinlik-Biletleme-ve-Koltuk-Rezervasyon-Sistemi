import { translateStatus } from '../utils/labels';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Heart, QrCode, Ticket, Trash2 } from 'lucide-react';
import { favoritesApi, notificationsApi, reservationsApi, ticketsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { EmptyState, ErrorState, PageSkeleton } from '../components/States';

export function MyTicketsPage() {
  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: ticketsApi.myTickets,
  });

  if (isLoading) return <PageSkeleton />;
  if (isError) return <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Biletlerim</h1>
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
          {data.map((ticket) => (
            <div
              key={ticket.ticketId}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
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
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <QrCode className="h-7 w-7" />
                </div>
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
              <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-600">
                Kod: {ticket.ticketCode}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function MyReservationsPage() {
  const queryClient = useQueryClient();
  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['my-reservations'],
    queryFn: reservationsApi.myReservations,
  });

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
          {data.map((res) => (
            <div
              key={res.reservationId}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-slate-900">{res.eventTitle}</h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {translateStatus(res.status)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Koltuklar: {res.items.map((i) => `${i.rowNumber}${i.seatNumber}`).join(', ')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Son Geçerlilik: {new Date(res.expiresAt).toLocaleString('tr-TR')}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-base font-bold text-indigo-600">
                  {res.totalPrice.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
                </span>
                {res.status === 'Pending' && (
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
          ))}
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
  const { data = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
  });

  const markReadMutation = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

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

      {data.length === 0 ? (
        <EmptyState
          title="Bildiriminiz yok"
          description="Rezervasyon, ödeme ve etkinlik güncellemeleri burada görünecektir."
        />
      ) : (
        <div className="space-y-3">
          {data.map((n) => (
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
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(n.createdAt).toLocaleString('tr-TR')}
                  </p>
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
          ))}
        </div>
      )}
    </div>
  );
}
