import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, Filter, Search, Users } from 'lucide-react';
import { eventsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { CardSkeletonGrid, EmptyState, ErrorState } from '../components/States';

export default function EventsPage() {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [pageNumber, setPageNumber] = useState(1);

  const { data: categories = [] } = useQuery({
    queryKey: ['events', 'categories'],
    queryFn: eventsApi.getCategories,
  });

  const { data: cities = [] } = useQuery({
    queryKey: ['events', 'cities'],
    queryFn: eventsApi.getCities,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['events', { search, city, category, sortBy, sortDirection, pageNumber }],
    queryFn: () =>
      eventsApi.list({
        search: search || undefined,
        city: city || undefined,
        category: category || undefined,
        sortBy,
        sortDirection,
        pageNumber,
        pageSize: 9,
      }),
  });

  const resetFilters = () => {
    setSearch('');
    setCity('');
    setCategory('');
    setSortBy('createdAt');
    setSortDirection('desc');
    setPageNumber(1);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 p-8 text-white shadow-sm">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          Etkinlikleri Keşfet &amp; Koltuğunu Seç
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100 sm:text-base">
          Konser, tiyatro ve konferanslarda gerçek zamanlı koltuk durumu ile güvenli rezervasyon ve
          anında QR bilet deneyimi.
        </p>
      </section>

      <section
        aria-label="Etkinlik filtreleri"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPageNumber(1);
              }}
              placeholder="Etkinlik ara (ör. konser, tiyatro)..."
              aria-label="Etkinlik ara"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          </div>

          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPageNumber(1);
            }}
            aria-label="Şehir filtresi"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Tüm Şehirler</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPageNumber(1);
            }}
            aria-label="Kategori filtresi"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Tüm Kategoriler</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={`${sortBy}:${sortDirection}`}
              onChange={(e) => {
                const [field, dir] = e.target.value.split(':') as [string, 'asc' | 'desc'];
                setSortBy(field);
                setSortDirection(dir);
                setPageNumber(1);
              }}
              aria-label="Sıralama"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="createdAt:desc">En Yeni</option>
              <option value="title:asc">İsim (A-Z)</option>
              <option value="durationMinutes:asc">Süre (Artan)</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              title="Filtreleri temizle"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"
            >
              <Filter className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {isLoading ? (
        <CardSkeletonGrid count={6} />
      ) : isError ? (
        <ErrorState message={extractProblemMessage(error)} onRetry={() => refetch()} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="Uygun etkinlik bulunamadı"
          description="Arama kriterlerinizi değiştirerek veya filtreleri sıfırlayarak tekrar deneyebilirsiniz."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Filtreleri Sıfırla
            </button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((ev) => (
              <article
                key={ev.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="relative h-44 bg-gradient-to-br from-indigo-100 via-violet-50 to-slate-100">
                  {ev.posterUrl ? (
                    <img
                      src={ev.posterUrl}
                      alt={ev.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-indigo-400">
                      <Calendar className="h-12 w-12" />
                    </div>
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-indigo-700 shadow-sm">
                    {ev.category}
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-slate-900/75 px-2.5 py-1 text-xs font-medium text-white">
                    {ev.status}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h2 className="line-clamp-2 text-lg font-bold text-slate-900">{ev.title}</h2>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {ev.durationMinutes} dk
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {ev.minimumAge > 0 ? `${ev.minimumAge}+ Yaş` : 'Tüm Yaşlar'}
                    </span>
                    <span>{ev.sessionCount} Oturum</span>
                  </div>

                  <div className="mt-auto pt-5">
                    <Link
                      to={`/events/${ev.id}`}
                      className="block w-full rounded-xl bg-indigo-600 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-indigo-700"
                    >
                      İncele &amp; Bilet Al
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <span className="text-slate-600">
              Toplam <strong>{data.totalCount}</strong> etkinlik (Sayfa {data.pageNumber} /{' '}
              {Math.max(data.totalPages, 1)})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!data.hasPreviousPage}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Önceki
              </button>
              <button
                type="button"
                disabled={!data.hasNextPage}
                onClick={() => setPageNumber((p) => p + 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Sonraki
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
