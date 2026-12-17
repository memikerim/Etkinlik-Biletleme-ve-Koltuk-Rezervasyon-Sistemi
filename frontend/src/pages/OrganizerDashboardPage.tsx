import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Pencil,
  PlusCircle,
  Send,
  Ticket,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { eventsApi, reportsApi, venuesApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { ErrorState, PageSkeleton } from '../components/States';
import { ConfirmModal } from '../components/ConfirmModal';
import { translateStatus } from '../utils/labels';
import { useAuthStore } from '../store/authStore';

function formatMoney(v: number) {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(v);
}

function extractUserIdFromToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as Record<string, unknown>;
    const id =
      payload.sub ??
      payload.nameid ??
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'];
    return typeof id === 'string' && id.trim().length > 0 ? id : null;
  } catch {
    return null;
  }
}

export default function OrganizerDashboardPage() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const isAdmin = role === 'Admin';
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const organizerId = user?.id ?? extractUserIdFromToken(accessToken);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastExportFile, setLastExportFile] = useState<string | null>(null);
  const [downloadingExport, setDownloadingExport] = useState(false);

  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Konser');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [minimumAge, setMinimumAge] = useState(0);
  const [posterUrl, setPosterUrl] = useState('');

  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [selectedVenueId, setSelectedVenueId] = useState<string>('');
  const [hallId, setHallId] = useState<string>('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [basePrice, setBasePrice] = useState(350);

  const dashboardQuery = useQuery({
    queryKey: ['organizer-dashboard'],
    queryFn: reportsApi.organizerDashboard,
  });

  const eventsQuery = useQuery({
    queryKey: ['organizer-events', isAdmin ? 'all' : organizerId ?? 'missing'],
    queryFn: () =>
      eventsApi.list({
        pageNumber: 1,
        pageSize: 50,
        status: 'All',
        ...(isAdmin || !organizerId ? {} : { organizerId }),
      }),
    enabled: isAdmin || Boolean(organizerId),
  });

  const selectedEventDetailQuery = useQuery({
    queryKey: ['organizer-event-detail', selectedEventId],
    queryFn: () => eventsApi.getById(selectedEventId),
    enabled: Boolean(selectedEventId),
  });

  const venuesQuery = useQuery({
    queryKey: ['venues-list'],
    queryFn: venuesApi.list,
  });

  const venueDetailQuery = useQuery({
    queryKey: ['venue-detail', selectedVenueId],
    queryFn: () => venuesApi.getById(selectedVenueId),
    enabled: Boolean(selectedVenueId),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['organizer-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['organizer-events'] });
    queryClient.invalidateQueries({ queryKey: ['events'] });
    if (selectedEventId) {
      queryClient.invalidateQueries({ queryKey: ['organizer-event-detail', selectedEventId] });
    }
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setTitle('');
    setDescription('');
    setCategory('Konser');
    setDurationMinutes(120);
    setMinimumAge(0);
    setPosterUrl('');
  };

  const saveEventMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category: category.trim(),
        durationMinutes: Number(durationMinutes),
        minimumAge: Number(minimumAge),
        posterUrl: posterUrl.trim() || null,
      };
      return editingEventId ? eventsApi.update(editingEventId, payload) : eventsApi.create(payload);
    },
    onSuccess: (saved) => {
      if (editingEventId) {
        setFeedback({ type: 'ok', text: `"${saved.title}" etkinliği güncellendi.` });
      } else {
        setFeedback({
          type: 'ok',
          text: `"${saved.title}" taslak olarak oluşturuldu. Şimdi sağdan seans ekleyip yayına alabilirsiniz.`,
        });
        setSelectedEventId(saved.id);
      }
      resetEventForm();
      refreshAll();
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const deleteEventMutation = useMutation({
    mutationFn: (id: string) => eventsApi.remove(id),
    onSuccess: (_d, deletedId) => {
      setFeedback({ type: 'ok', text: 'Etkinlik silindi.' });
      if (selectedEventId === deletedId) setSelectedEventId('');
      if (editingEventId === deletedId) resetEventForm();
      refreshAll();
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const createSessionMutation = useMutation({
    mutationFn: () =>
      eventsApi.createSession(selectedEventId, {
        hallId,
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        basePrice: Number(basePrice),
      }),
    onSuccess: () => {
      setFeedback({
        type: 'ok',
        text: 'Seans başarıyla eklendi! Etkinlik hâlâ taslaksa "Yayına Al" butonuna tıklayabilirsiniz.',
      });
      setStartTime('');
      setEndTime('');
      refreshAll();
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => eventsApi.publish(id),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Etkinlik yayına alındı ve ana sayfada görünür oldu.' });
      refreshAll();
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => eventsApi.cancel(id),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Etkinlik iptal edildi.' });
      refreshAll();
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const triggerCsvDownload = async (fileName: string, maxAttempts = 6) => {
    setDownloadingExport(true);
    try {
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const blob = await reportsApi.downloadExport(fileName);
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.URL.revokeObjectURL(url);
          return true;
        } catch {
          if (attempt < maxAttempts - 1) {
            await new Promise((r) => window.setTimeout(r, 1500));
          }
        }
      }
      setFeedback({
        type: 'err',
        text: 'CSV dosyası indirilemedi veya henüz hazır değil. Birkaç saniye sonra tekrar deneyin ya da yeni rapor oluşturun.',
      });
      return false;
    } finally {
      setDownloadingExport(false);
    }
  };

  const exportMutation = useMutation({
    mutationFn: (format: 'csv' | 'excel' | 'pdf') =>
      reportsApi.exportReport('sales-summary', format),
    onSuccess: (res) => {
      const fileName = `${res.reportType}-${res.exportId.replace(/-/g, '')}.csv`;
      setLastExportFile(fileName);
      setFeedback({
        type: 'ok',
        text: res.message || `Rapor dışa aktarma talebi alındı (${res.format?.toUpperCase()} • ${res.status}).`,
      });
      void triggerCsvDownload(fileName, 6);
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const startEditEvent = async (eventId: string) => {
    setFeedback(null);
    try {
      const detail = await eventsApi.getById(eventId);
      setEditingEventId(detail.id);
      setTitle(detail.title);
      setDescription(detail.description);
      setCategory(detail.category);
      setDurationMinutes(detail.durationMinutes);
      setMinimumAge(detail.minimumAge);
      setPosterUrl(detail.posterUrl ?? '');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFeedback({ type: 'err', text: extractProblemMessage(err) });
    }
  };

  const handleSaveEvent = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    saveEventMutation.mutate();
  };

  const handleCreateSession = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selectedEventId || !hallId || !startTime || !endTime) {
      setFeedback({
        type: 'err',
        text: 'Lütfen etkinlik, salon, başlangıç ve bitiş tarihlerini eksiksiz doldurun.',
      });
      return;
    }
    createSessionMutation.mutate();
  };

  if (dashboardQuery.isLoading || eventsQuery.isLoading) return <PageSkeleton />;
  if (dashboardQuery.isError) {
    return (
      <ErrorState
        message={extractProblemMessage(dashboardQuery.error)}
        onRetry={() => dashboardQuery.refetch()}
      />
    );
  }

  const dash = dashboardQuery.data;
  const events = eventsQuery.data?.items ?? [];
  const venues = venuesQuery.data ?? [];
  const halls = venueDetailQuery.data?.halls ?? [];

  const inputClass =
    'w-full rounded-md border border-[#DADCE0] bg-white px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]';

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#202124]">Organizatör Paneli</h1>
          <p className="text-xs text-[#5F6368]">
            Etkinlik ve seanslarınızı yönetin, satış grafiklerini inceleyin ve rapor dışa aktarın.
          </p>
        </div>

        <button
          type="button"
          disabled={exportMutation.isPending}
          onClick={() => exportMutation.mutate('csv')}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#DADCE0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5 text-[#1A73E8]" />
          CSV İndir
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
              : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{feedback.text}</span>
          {feedback.type === 'ok' && lastExportFile && (
            <button
              type="button"
              disabled={downloadingExport}
              onClick={() => void triggerCsvDownload(lastExportFile, 3)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#137333] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <Download className="h-3 w-3" />
              {downloadingExport ? 'İndiriliyor...' : 'CSV Dosyasını İndir'}
            </button>
          )}
        </div>
      )}

      {dash && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
            <p className="text-xs font-medium text-[#5F6368]">Toplam Etkinlik</p>
            <p className="mt-1 text-xl font-semibold text-[#202124]">{dash.totalEvents}</p>
            <p className="mt-0.5 text-[11px] text-[#137333]">{dash.publishedEvents} yayında</p>
          </div>
          <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
            <p className="text-xs font-medium text-[#5F6368]">Satılan Bilet</p>
            <p className="mt-1 text-xl font-semibold text-[#202124]">{dash.totalTicketsSold}</p>
            <p className="mt-0.5 text-[11px] text-[#5F6368]">{dash.refundedTickets} iade</p>
          </div>
          <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
            <p className="text-xs font-medium text-[#5F6368]">Toplam Gelir</p>
            <p className="mt-1 text-xl font-semibold text-[#1A73E8]">
              {formatMoney(dash.totalRevenue)}
            </p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#5F6368]">
              <TrendingUp className="h-3 w-3" />
              Ort. doluluk %{dash.averageOccupancyRate.toFixed(1)}
            </p>
          </div>
          <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
            <p className="text-xs font-medium text-[#5F6368]">En Çok Satan</p>
            <p className="mt-1 truncate text-lg font-semibold text-[#202124]">
              {dash.topSellingTicketType || '—'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5F6368]">Bilet kategorisi</p>
          </div>
        </div>
      )}

      {dash && (dash.dailySales.length > 0 || dash.revenueByEvent.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-[#202124]">Günlük Gelir Trendi</h2>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash.dailySales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5F6368' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5F6368' }} />
                  <Tooltip formatter={(val) => formatMoney(Number(val ?? 0))} />
                  <Bar dataKey="revenue" name="Gelir" fill="#1A73E8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
            <h2 className="mb-3 text-sm font-semibold text-[#202124]">Etkinlik Bazlı Gelir</h2>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash.revenueByEvent}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" />
                  <XAxis dataKey="eventTitle" tick={{ fontSize: 11, fill: '#5F6368' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5F6368' }} />
                  <Tooltip formatter={(val) => formatMoney(Number(val ?? 0))} />
                  <Bar
                    dataKey="totalRevenue"
                    name="Toplam Gelir"
                    fill="#137333"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <form
          onSubmit={handleSaveEvent}
          className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <PlusCircle className="h-4 w-4 text-[#1A73E8]" />
              <h2 className="text-sm font-semibold text-[#202124]">
                {editingEventId ? 'Etkinliği Düzenle' : '1. Yeni Etkinlik Oluştur'}
              </h2>
            </div>
            {editingEventId && (
              <button
                type="button"
                onClick={resetEventForm}
                className="text-xs font-medium text-[#5F6368] hover:text-[#202124]"
              >
                Vazgeç
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                Etkinlik Başlığı
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Caz Gecesi 2026"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Açıklama</label>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Etkinlik hakkında kısa bilgi..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                <option value="Konser">Konser</option>
                <option value="Tiyatro">Tiyatro</option>
                <option value="Festival">Festival</option>
                <option value="StandUp">StandUp</option>
                <option value="Spor">Spor</option>
                <option value="Sinema">Sinema</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                Süre (Dakika)
              </label>
              <input
                type="number"
                min={15}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Minimum Yaş</label>
              <input
                type="number"
                min={0}
                value={minimumAge}
                onChange={(e) => setMinimumAge(Number(e.target.value))}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                Afiş URL (Opsiyonel)
              </label>
              <input
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saveEventMutation.isPending}
            className="w-full rounded-md bg-[#1A73E8] py-2 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
          >
            {saveEventMutation.isPending
              ? 'Kaydediliyor...'
              : editingEventId
                ? 'Değişiklikleri Kaydet'
                : 'Taslak Etkinlik Oluştur'}
          </button>
        </form>

        <form
          onSubmit={handleCreateSession}
          className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 lg:col-span-6"
        >
          <div className="flex items-center gap-1.5">
            <CalendarPlus className="h-4 w-4 text-[#1A73E8]" />
            <h2 className="text-sm font-semibold text-[#202124]">2. Etkinliğe Seans Ekle</h2>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Etkinlik Seç</label>
              <select
                required
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className={inputClass}
              >
                <option value="">-- Etkinlik seçiniz --</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({translateStatus(ev.status)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Mekân</label>
              <select
                required
                value={selectedVenueId}
                onChange={(e) => {
                  setSelectedVenueId(e.target.value);
                  setHallId('');
                }}
                className={inputClass}
              >
                <option value="">-- Mekân seçiniz --</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Salon</label>
              <select
                required
                disabled={!selectedVenueId}
                value={hallId}
                onChange={(e) => setHallId(e.target.value)}
                className={`${inputClass} disabled:opacity-50`}
              >
                <option value="">
                  {selectedVenueId
                    ? halls.length > 0
                      ? '-- Salon seçiniz --'
                      : 'Bu mekânda salon yok (Admin Panelinden ekleyin)'
                    : 'Önce mekân seçin'}
                </option>
                {halls.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} (Koltuk: {h.currentSeatCount}/{h.totalCapacity})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                Başlangıç Tarihi & Saati
              </label>
              <input
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                Bitiş Tarihi & Saati
              </label>
              <input
                type="datetime-local"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">
                Taban Bilet Fiyatı (₺)
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
                className={inputClass}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={createSessionMutation.isPending || !selectedEventId || !hallId}
            className="w-full rounded-md bg-[#1A73E8] py-2 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
          >
            {createSessionMutation.isPending ? 'Seans Ekleniyor...' : 'Seansı Kaydet'}
          </button>

          {selectedEventDetailQuery.data && selectedEventDetailQuery.data.sessions.length > 0 && (
            <div className="rounded-md border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
              <p className="mb-1.5 text-xs font-medium text-[#5F6368]">
                Mevcut Seanslar ({selectedEventDetailQuery.data.sessions.length})
              </p>
              <div className="space-y-1">
                {selectedEventDetailQuery.data.sessions.map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between rounded border border-[#E8EAED] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="text-[#202124]">
                      {s.venueName} / {s.hallName} •{' '}
                      {new Date(s.startTime).toLocaleString('tr-TR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span className="font-medium text-[#1A73E8]">{formatMoney(s.basePrice)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>

      <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-[#202124]">Etkinliklerim ve Durum Yönetimi</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DADCE0] font-medium text-[#5F6368]">
                <th className="py-2.5 pr-3">Etkinlik</th>
                <th className="px-3 py-2.5">Kategori</th>
                <th className="px-3 py-2.5">Seans</th>
                <th className="px-3 py-2.5">Durum</th>
                <th className="py-2.5 pl-3 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAED]">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-[#F8F9FA]">
                  <td className="py-2.5 pr-3 font-medium text-[#202124]">
                    <div className="flex items-center gap-2">
                      <Ticket className="h-3.5 w-3.5 text-[#1A73E8]" />
                      <span>{ev.title}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[#5F6368]">{ev.category}</td>
                  <td className="px-3 py-2.5 text-[#5F6368]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {ev.sessionCount}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                        ev.status === 'Published'
                          ? 'bg-[#E6F4EA] text-[#137333]'
                          : ev.status === 'Draft'
                            ? 'bg-[#FEF7E0] text-[#B06000]'
                            : 'bg-[#FCE8E6] text-[#C5221F]'
                      }`}
                    >
                      {translateStatus(ev.status)}
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedEventId(ev.id)}
                        className="rounded-md border border-[#DADCE0] bg-white px-2 py-1 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                      >
                        Seans Ekle
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditEvent(ev.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DADCE0] bg-white px-2 py-1 text-xs font-medium text-[#202124] hover:bg-[#E8F0FE] hover:text-[#1A73E8]"
                      >
                        <Pencil className="h-3 w-3" />
                        Düzenle
                      </button>
                      {ev.status === 'Draft' && (
                        <button
                          type="button"
                          disabled={publishMutation.isPending}
                          onClick={() => publishMutation.mutate(ev.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#1A73E8] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          Yayına Al
                        </button>
                      )}
                      {ev.status !== 'Cancelled' && (
                        <button
                          type="button"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(ev.id)}
                          className="rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-2 py-1 text-xs font-medium text-[#C5221F] hover:bg-[#FAD2CF]/60 disabled:opacity-50"
                        >
                          İptal
                        </button>
                      )}
                      <button
                        type="button"
                        title="Etkinliği Sil"
                        disabled={deleteEventMutation.isPending}
                        onClick={() => setDeleteTarget({ id: ev.id, title: ev.title })}
                        className="rounded-md p-1 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <Link
                        to={`/events/${ev.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DADCE0] bg-white px-2 py-1 text-xs font-medium text-[#5F6368] hover:bg-[#F8F9FA]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Gör
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Etkinliği Sil"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" etkinliğini silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
            : ''
        }
        confirmLabel="Sil"
        variant="danger"
        loading={deleteEventMutation.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteEventMutation.mutate(deleteTarget.id, {
            onSettled: () => setDeleteTarget(null),
          });
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
