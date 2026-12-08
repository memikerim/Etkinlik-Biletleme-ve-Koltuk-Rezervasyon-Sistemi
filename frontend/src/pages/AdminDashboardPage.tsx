import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, Plus } from 'lucide-react';
import { reportsApi, venuesApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { ErrorState, PageSkeleton } from '../components/States';

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [venueName, setVenueName] = useState('');
  const [venueCity, setVenueCity] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: dashboard, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['reports', 'admin-dashboard'],
    queryFn: reportsApi.adminDashboard,
  });

  const { data: venues = [] } = useQuery({
    queryKey: ['venues'],
    queryFn: venuesApi.list,
  });

  const createVenueMutation = useMutation({
    mutationFn: () => venuesApi.create({ name: venueName, city: venueCity, address: venueAddress }),
    onSuccess: (created) => {
      setVenueName('');
      setVenueCity('');
      setVenueAddress('');
      setFeedback(`"${created.name}" mekânı eklendi.`);
      queryClient.invalidateQueries({ queryKey: ['venues'] });
    },
    onError: (err) => setFeedback(extractProblemMessage(err)),
  });

  if (isLoading) return <PageSkeleton />;
  if (isError || !dashboard) {
    return (
      <ErrorState
        message={extractProblemMessage(error, 'Admin paneli yüklenemedi.')}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Yönetim Paneli</h1>
        <p className="text-sm text-slate-500">Sistem özeti, mekânlar ve performans metrikleri</p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Metric label="Toplam Kullanıcı" value={String(dashboard.totalUsers)} />
        <Metric label="Organizatör" value={String(dashboard.totalOrganizers)} />
        <Metric label="Toplam Etkinlik" value={String(dashboard.totalEvents)} />
        <Metric
          label="İşlem Hacmi"
          value={dashboard.totalTransactionVolume.toLocaleString('tr-TR', {
            style: 'currency',
            currency: 'TRY',
          })}
        />
        <Metric label="Başarısız Ödeme %" value={`%${dashboard.failedPaymentRate.toFixed(1)}`} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">En Popüler Şehirler</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.topCities}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Etkinlik" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-slate-900">En Popüler Kategoriler</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.topCategories}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Etkinlik" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900">
          <Building2 className="h-5 w-5 text-indigo-600" />
          Mekân Yönetimi ({venues.length})
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createVenueMutation.mutate();
          }}
          className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-4"
        >
          <input
            required
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder="Mekân Adı"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            value={venueCity}
            onChange={(e) => setVenueCity(e.target.value)}
            placeholder="Şehir"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            value={venueAddress}
            onChange={(e) => setVenueAddress(e.target.value)}
            placeholder="Adres"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={createVenueMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            Mekân Ekle
          </button>
        </form>

        <div className="divide-y divide-slate-100 text-sm">
          {venues.map((v) => (
            <div key={v.id} className="flex items-center justify-between py-3">
              <div>
                <p className="font-semibold text-slate-900">{v.name}</p>
                <p className="text-xs text-slate-500">
                  {v.city} — {v.address}
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                {v.hallCount} Salon
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-extrabold text-slate-900">{value}</p>
    </div>
  );
}
