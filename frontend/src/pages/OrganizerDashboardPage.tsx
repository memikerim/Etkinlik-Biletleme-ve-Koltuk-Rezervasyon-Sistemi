import { useState } from 'react';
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
import { Download, PlusCircle } from 'lucide-react';
import { eventsApi, reportsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { ErrorState, PageSkeleton } from '../components/States';

export default function OrganizerDashboardPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Konser');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [minimumAge, setMinimumAge] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['reports', 'organizer-dashboard'],
    queryFn: reportsApi.organizerDashboard,
  });

  const createEventMutation = useMutation({
    mutationFn: () =>
      eventsApi.create({
        title,
        description,
        category,
        durationMinutes,
        minimumAge,
      }),
    onSuccess: (created) => {
      setTitle('');
      setDescription('');
      setStatusMessage(`"${created.title}" taslak olarak oluşturuldu.`);
      queryClient.invalidateQueries({ queryKey: ['reports', 'organizer-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => setStatusMessage(extractProblemMessage(err)),
  });

  const exportMutation = useMutation({
    mutationFn: (format: 'csv' | 'excel' | 'pdf') =>
      reportsApi.exportReport('sales-summary', format),
    onSuccess: () => {
      setStatusMessage('Rapor dışa aktarım işi kuyruğa alındı. Hazır olduğunda bildirim alacaksınız.');
    },
    onError: (err) => setStatusMessage(extractProblemMessage(err)),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError || !data) {
    return (
      <ErrorState
        message={extractProblemMessage(error, 'Organizatör paneli yüklenemedi.')}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Organizatör Paneli</h1>
          <p className="text-sm text-slate-500">Satış metrikleri, doluluk oranları ve etkinlik yönetimi</p>
        </div>
        <div className="flex gap-2">
          {(['csv', 'excel', 'pdf'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => exportMutation.mutate(fmt)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold uppercase text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              {fmt}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-800">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Toplam Etkinlik" value={String(data.totalEvents)} />
        <StatCard label="Yayındaki Etkinlik" value={String(data.publishedEvents)} />
        <StatCard label="Satılan Bilet" value={String(data.totalTicketsSold)} />
        <StatCard
          label="Toplam Gelir"
          value={data.totalRevenue.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' })}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">Etkinlik Bazlı Gelir</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.revenueByEvent}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="eventTitle" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="totalRevenue" name="Gelir (TRY)" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">Bölüm Bazlı Doluluk (%)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryOccupancies}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="occupancyRate" name="Doluluk (%)" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900">
          <PlusCircle className="h-5 w-5 text-indigo-600" />
          Yeni Etkinlik Oluştur
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createEventMutation.mutate();
          }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Etkinlik Başlığı"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Kategori (Konser, Tiyatro...)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={15}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            placeholder="Süre (dk)"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            value={minimumAge}
            onChange={(e) => setMinimumAge(Number(e.target.value))}
            placeholder="Yaş Sınırı"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Etkinlik açıklaması..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={createEventMutation.isPending}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {createEventMutation.isPending ? 'Oluşturuluyor...' : 'Taslak Etkinlik Oluştur'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p>
    </div>
  );
}
