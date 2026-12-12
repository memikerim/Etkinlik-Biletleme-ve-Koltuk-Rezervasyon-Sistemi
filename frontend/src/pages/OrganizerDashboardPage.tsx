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
  const organizerId = user?.id ?? extractUserIdFromToken(accessToken);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastExportFile, setLastExportFile] = useState<string | null>(null);
  const [downloadingExport, setDownloadingExport] = useState(false);

  // Yeni / Düzenle Etkinlik Formu
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Konser');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [minimumAge, setMinimumAge] = useState(0);
  const [posterUrl, setPosterUrl] = useState('');

  // Seans Ekleme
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

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Organizatör Paneli
          </h1>
          <p className="text-sm text-slate-500">
            Etkinlik ve seanslarınızı yönetin, satış grafiklerini inceleyin ve rapor dışa aktarın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportMutation.isPending}
            onClick={() => exportMutation.mutate('csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV İndir
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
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
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadingExport ? 'İndiriliyor...' : 'CSV Dosyasını İndir'}
            </button>
          )}
        </div>
      )}

      {/* KPI Kartları */}
      {dash && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Toplam Etkinlik
            </p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{dash.totalEvents}</p>
            <p className="mt-1 text-xs text-emerald-600">{dash.publishedEvents} yayında</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Satılan Bilet
            </p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">{dash.totalTicketsSold}</p>
            <p className="mt-1 text-xs text-slate-500">{dash.refundedTickets} iade</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Toplam Gelir
            </p>
            <p className="mt-2 text-2xl font-extrabold text-indigo-600">
              {formatMoney(dash.totalRevenue)}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
              <TrendingUp className="h-3.5 w-3.5" />
              Ort. doluluk %{dash.averageOccupancyRate.toFixed(1)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              En Çok Satan
            </p>
            <p className="mt-2 truncate text-xl font-extrabold text-slate-900">
              {dash.topSellingTicketType || '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">Bilet kategorisi</p>
          </div>
        </div>
      )}

      {/* Grafikler */}
      {dash && (dash.dailySales.length > 0 || dash.revenueByEvent.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <h2 className="mb-4 text-base font-bold text-slate-900">Günlük Gelir Trendi</h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash.dailySales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatMoney(Number(val ?? 0))} />
                  <Bar dataKey="revenue" name="Gelir" fill="#4f46e5" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <h2 className="mb-4 text-base font-bold text-slate-900">Etkinlik Bazlı Gelir</h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash.revenueByEvent}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="eventTitle" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => formatMoney(Number(val ?? 0))} />
                  <Bar
                    dataKey="totalRevenue"
                    name="Toplam Gelir"
                    fill="#10b981"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Üst Formlar: Yeni/Düzenle Etkinlik + Seans Ekle */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveEvent}
          className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-indigo-600" />
              <h2 className="text-lg font-bold text-slate-900">
                {editingEventId ? 'Etkinliği Düzenle' : '1. Yeni Etkinlik Oluştur'}
              </h2>
            </div>
            {editingEventId && (
              <button
                type="button"
                onClick={resetEventForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Vazgeç
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Etkinlik Başlığı
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Caz Gecesi 2026"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Açıklama</label>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Etkinlik hakkında kısa bilgi..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Süre (Dakika)
              </label>
              <input
                type="number"
                min={15}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Minimum Yaş</label>
              <input
                type="number"
                min={0}
                value={minimumAge}
                onChange={(e) => setMinimumAge(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Afiş URL (Opsiyonel)
              </label>
              <input
                value={posterUrl}
                onChange={(e) => setPosterUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saveEventMutation.isPending}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {saveEventMutation.isPending
              ? 'Kaydediliyor...'
              : editingEventId
                ? 'Değişiklikleri Kaydet'
                : 'Taslak Etkinlik Oluştur'}
          </button>
        </form>

        {/* Seçili Etkinliğe Seans Ekle */}
        <form
          onSubmit={handleCreateSession}
          className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-6"
        >
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">2. Etkinliğe Seans Ekle</h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">Etkinlik Seç</label>
              <select
                required
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">Mekân</label>
              <select
                required
                value={selectedVenueId}
                onChange={(e) => {
                  setSelectedVenueId(e.target.value);
                  setHallId('');
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">Salon</label>
              <select
                required
                disabled={!selectedVenueId}
                value={hallId}
                onChange={(e) => setHallId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white disabled:opacity-50"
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
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Başlangıç Tarihi & Saati
              </label>
              <input
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Bitiş Tarihi & Saati
              </label>
              <input
                type="datetime-local"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Taban Bilet Fiyatı (₺)
              </label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={createSessionMutation.isPending || !selectedEventId || !hallId}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {createSessionMutation.isPending ? 'Seans Ekleniyor...' : 'Seansı Kaydet'}
          </button>

          {selectedEventDetailQuery.data && selectedEventDetailQuery.data.sessions.length > 0 && (
            <div className="rounded-2xl bg-slate-50 p-3.5">
              <p className="mb-2 text-xs font-bold text-slate-600">
                Seçili Etkinliğin Mevcut Seansları ({selectedEventDetailQuery.data.sessions.length})
              </p>
              <div className="space-y-1.5">
                {selectedEventDetailQuery.data.sessions.map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-xs shadow-2xs"
                  >
                    <span className="font-medium text-slate-700">
                      {s.venueName} / {s.hallName} •{' '}
                      {new Date(s.startTime).toLocaleString('tr-TR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span className="font-bold text-indigo-600">{formatMoney(s.basePrice)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Etkinlik Listesi */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Etkinliklerim ve Durum Yönetimi</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                <th className="py-3 pr-4">Etkinlik</th>
                <th className="px-3 py-3">Kategori</th>
                <th className="px-3 py-3">Seans</th>
                <th className="px-3 py-3">Durum</th>
                <th className="py-3 pl-3 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 pr-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-indigo-500" />
                      <span>{ev.title}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-slate-600">{ev.category}</td>
                  <td className="px-3 py-3.5 text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {ev.sessionCount}
                    </span>
                  </td>
                  <td className="px-3 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        ev.status === 'Published'
                          ? 'bg-emerald-100 text-emerald-800'
                          : ev.status === 'Draft'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {translateStatus(ev.status)}
                    </span>
                  </td>
                  <td className="py-3.5 pl-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedEventId(ev.id)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Seans Ekle
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditEvent(ev.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <Pencil className="h-3 w-3" />
                        Düzenle
                      </button>
                      {ev.status === 'Draft' && (
                        <button
                          type="button"
                          disabled={publishMutation.isPending}
                          onClick={() => publishMutation.mutate(ev.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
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
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                        >
                          İptal
                        </button>
                      )}
                      <button
                        type="button"
                        title="Etkinliği Sil"
                        disabled={deleteEventMutation.isPending}
                        onClick={() => {
                          if (window.confirm(`"${ev.title}" etkinliğini silmek istediğinize emin misiniz?`)) {
                            deleteEventMutation.mutate(ev.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <Link
                        to={`/events/${ev.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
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
    </div>
  );
}