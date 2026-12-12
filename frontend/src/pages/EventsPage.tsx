import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  Clock,
  Flame,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { eventsApi, venuesApi } from '../api/endpoints';
import { EmptyState, ErrorState, PageSkeleton } from '../components/States';
import { extractProblemMessage } from '../api/client';
import type { EventSummaryDto } from '../types/api';

const CATEGORY_GRADIENTS: Record<string, string> = {
  Konser: 'from-indigo-600 via-violet-600 to-purple-700',
  Tiyatro: 'from-rose-600 via-pink-600 to-amber-600',
  Festival: 'from-amber-500 via-orange-500 to-rose-600',
  Spor: 'from-emerald-600 via-teal-600 to-cyan-700',
  StandUp: 'from-fuchsia-600 via-purple-600 to-indigo-700',
  Sinema: 'from-slate-700 via-slate-800 to-indigo-900',
};

function getGradient(category: string) {
  return CATEGORY_GRADIENTS[category] ?? 'from-indigo-600 via-blue-600 to-violet-700';
}

function EventCard({ event, featured = false }: { event: EventSummaryDto; featured?: boolean }) {
  const formattedDate = event.nextSessionDate
    ? new Date(event.nextSessionDate).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
      })
    : null;

  const formattedMinPrice =
    typeof event.minPrice === 'number'
      ? new Intl.NumberFormat('tr-TR', {
          style: 'currency',
          currency: 'TRY',
          maximumFractionDigits: 0,
        }).format(event.minPrice)
      : null;

  const highlightParts = [
    formattedDate,
    event.city,
    formattedMinPrice ? `${formattedMinPrice}’den başlayan` : null,
  ].filter(Boolean);

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg"
    >
      <div className={`relative h-48 w-full overflow-hidden bg-gradient-to-br ${getGradient(event.category)}`}>
        {event.posterUrl ? (
          <img
            src={event.posterUrl}
            alt={event.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent" />

        <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
          <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur">
            {event.category}
          </span>
          {featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-semibold text-slate-900 shadow-sm">
              <Flame className="h-3.5 w-3.5" />
              Popüler
            </span>
          )}
        </div>

        <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between text-white">
          <div className="flex items-center gap-1.5 text-xs font-medium text-white/90">
            <Calendar className="h-3.5 w-3.5" />
            <span>{event.sessionCount} aktif seans</span>
          </div>
          {event.minimumAge > 0 && (
            <span className="rounded-md bg-black/45 px-2 py-0.5 text-[11px] font-medium backdrop-blur">
              +{event.minimumAge} Yaş
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h3 className="line-clamp-2 text-lg font-bold tracking-tight text-slate-900 transition-colors group-hover:text-indigo-600">
            {event.title}
          </h3>
          {highlightParts.length > 0 && (
            <p className="mt-2 text-xs font-semibold text-indigo-700">
              {highlightParts.join(' · ')}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {event.durationMinutes} dk
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              {event.minimumAge > 0 ? `${event.minimumAge}+ yaş sınırı` : 'Tüm yaşlar'}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
          {formattedMinPrice ? (
            <span className="text-xs font-bold text-slate-800">
              {formattedMinPrice}
              <span className="font-normal text-slate-500">’den başlayan</span>
            </span>
          ) : (
            <span className="text-xs font-medium text-emerald-700">Anlık Koltuk Seçimi</span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition-colors group-hover:bg-indigo-600 group-hover:text-white">
            <Ticket className="h-3.5 w-3.5" />
            Bilet Al
          </span>
        </div>
      </div>
    </Link>
  );
}
export default function EventsPage() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedVenueId, setSelectedVenueId] = useState('');
  const [selectedOrganizerId, setSelectedOrganizerId] = useState('');
  const [startDateFrom, setStartDateFrom] = useState('');
  const [startDateTo, setStartDateTo] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [maxMinimumAge, setMaxMinimumAge] = useState('');
  const [statusFilter, setStatusFilter] = useState('Published');
  const [sortOption, setSortOption] = useState('createdAt:desc');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);

  const categoriesQuery = useQuery({
    queryKey: ['event-categories'],
    queryFn: eventsApi.getCategories,
  });

  const citiesQuery = useQuery({
    queryKey: ['event-cities'],
    queryFn: eventsApi.getCities,
  });

  const organizersQuery = useQuery({
    queryKey: ['event-organizers'],
    queryFn: eventsApi.getOrganizers,
    retry: false,
  });

  const venuesQuery = useQuery({
    queryKey: ['venues-public'],
    queryFn: venuesApi.list,
    retry: false,
  });

  const popularQuery = useQuery({
    queryKey: ['popular-events'],
    queryFn: () => eventsApi.getPopular(3),
  });

  const [sortBy, sortDirection] = sortOption.split(':') as [string, 'asc' | 'desc'];

  const eventsQuery = useQuery({
    queryKey: [
      'events',
      {
        search,
        selectedCategory,
        selectedCity,
        selectedVenueId,
        selectedOrganizerId,
        startDateFrom,
        startDateTo,
        minPrice,
        maxPrice,
        maxMinimumAge,
        statusFilter,
        sortOption,
        pageNumber,
      },
    ],
    queryFn: () =>
      eventsApi.list({
        search: search.trim() || undefined,
        category: selectedCategory || undefined,
        city: selectedCity || undefined,
        venueId: selectedVenueId || undefined,
        organizerId: selectedOrganizerId || undefined,
        startDateFrom: startDateFrom ? new Date(`${startDateFrom}T00:00:00`).toISOString() : undefined,
        startDateTo: startDateTo ? new Date(`${startDateTo}T23:59:59`).toISOString() : undefined,
        minPrice: minPrice !== '' ? Number(minPrice) : undefined,
        maxPrice: maxPrice !== '' ? Number(maxPrice) : undefined,
        maxMinimumAge: maxMinimumAge !== '' ? Number(maxMinimumAge) : undefined,
        status: statusFilter || undefined,
        sortBy,
        sortDirection,
        pageNumber,
        pageSize: 9,
      }),
  });

  const categories = categoriesQuery.data ?? [];
  const cities = citiesQuery.data ?? [];
  const venues = venuesQuery.data ?? [];
  const organizers = organizersQuery.data ?? [];
  const popularEvents = popularQuery.data ?? [];

  const hasActiveFilter = Boolean(
    search.trim() ||
      selectedCategory ||
      selectedCity ||
      selectedVenueId ||
      selectedOrganizerId ||
      startDateFrom ||
      startDateTo ||
      minPrice !== '' ||
      maxPrice !== '' ||
      maxMinimumAge !== '' ||
      statusFilter !== 'Published' ||
      sortOption !== 'createdAt:desc',
  );

  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('');
    setSelectedCity('');
    setSelectedVenueId('');
    setSelectedOrganizerId('');
    setStartDateFrom('');
    setStartDateTo('');
    setMinPrice('');
    setMaxPrice('');
    setMaxMinimumAge('');
    setStatusFilter('Published');
    setSortOption('createdAt:desc');
    setPageNumber(1);
  };

  return (
    <div className="space-y-10 pb-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/60 to-amber-50/50 p-6 shadow-sm sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-indigo-200/35 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-amber-200/30 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-xs">
            <Sparkles className="h-3.5 w-3.5" />
            Canlı Koltuk Seçimi & Anında QR Bilet
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Unutulmaz sahne deneyimini{' '}
            <span className="text-indigo-600">yerinden seç</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
            Konser, tiyatro, festival ve özel gösterilerde gerçek zamanlı koltuk haritasıyla
            yerini saniyeler içinde ayırt.
          </p>

          {/* Search & Filter Bar */}
          <div className="mt-7 rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-md">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="relative sm:col-span-5">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPageNumber(1);
                  }}
                  aria-label="Etkinlik ara"
                  placeholder="Etkinlik, sanatçı veya konser ara..."
                  className="w-full rounded-xl border border-transparent bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-300 focus:bg-white"
                />
              </div>

              <div className="relative sm:col-span-3">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  aria-label="Şehir filtresi"
                  value={selectedCity}
                  onChange={(e) => {
                    setSelectedCity(e.target.value);
                    setPageNumber(1);
                  }}
                  className="w-full appearance-none rounded-xl border border-transparent bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-indigo-300 focus:bg-white"
                >
                  <option value="">Tüm Şehirler</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative sm:col-span-2">
                <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  aria-label="Kategori filtresi"
                  value={selectedCategory}
                  onChange={(e) => {
                    setSelectedCategory(e.target.value);
                    setPageNumber(1);
                  }}
                  className="w-full appearance-none rounded-xl border border-transparent bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-700 outline-none transition focus:border-indigo-300 focus:bg-white"
                >
                  <option value="">Tüm Kategoriler</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition ${
                    showAdvanced
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filtreler
                </button>
              </div>
            </div>

            {showAdvanced && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-left sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Başlangıç Tarihi</label>
                  <input
                    type="date"
                    value={startDateFrom}
                    onChange={(e) => {
                      setStartDateFrom(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Bitiş Tarihi</label>
                  <input
                    type="date"
                    value={startDateTo}
                    onChange={(e) => {
                      setStartDateTo(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Min. Fiyat (₺)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={minPrice}
                    onChange={(e) => {
                      setMinPrice(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Maks. Fiyat (₺)</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="5000"
                    value={maxPrice}
                    onChange={(e) => {
                      setMaxPrice(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Mekân</label>
                  <select
                    value={selectedVenueId}
                    onChange={(e) => {
                      setSelectedVenueId(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  >
                    <option value="">Tüm Mekânlar</option>
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.city})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Organizatör</label>
                  <select
                    value={selectedOrganizerId}
                    onChange={(e) => {
                      setSelectedOrganizerId(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  >
                    <option value="">Tüm Organizatörler</option>
                    {organizers.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Yaş Sınırı</label>
                  <select
                    value={maxMinimumAge}
                    onChange={(e) => {
                      setMaxMinimumAge(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  >
                    <option value="">Fark Etmez</option>
                    <option value="0">Sadece Tüm Yaşlar</option>
                    <option value="7">7+ ve altı</option>
                    <option value="13">13+ ve altı</option>
                    <option value="16">16+ ve altı</option>
                    <option value="18">18+ ve altı</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Satış Durumu</label>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  >
                    <option value="Published">Satışta (Yayında)</option>
                    <option value="Completed">Tamamlananlar</option>
                    <option value="Cancelled">İptal Edilenler</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">Sıralama</label>
                  <select
                    value={sortOption}
                    onChange={(e) => {
                      setSortOption(e.target.value);
                      setPageNumber(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-300 focus:bg-white"
                  >
                    <option value="createdAt:desc">En Yeni</option>
                    <option value="startDate:asc">En Yakın Tarih</option>
                    <option value="price:asc">Fiyat: Artan</option>
                    <option value="price:desc">Fiyat: Azalan</option>
                    <option value="title:asc">İsme Göre (A-Z)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Quick Category Pills */}
          {categories.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('');
                  setPageNumber(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === ''
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white/90 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                Tümü
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setPageNumber(1);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    selectedCategory === cat
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white/90 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Popular Showcase */}
      {!hasActiveFilter && popularEvents.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
                <Flame className="h-5 w-5 text-amber-500" />
                Öne Çıkan Etkinlikler
              </h2>
              <p className="text-sm text-slate-500">En çok ilgi gören yaklaşan etkinlikler</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {popularEvents.map((ev) => (
              <EventCard key={ev.id} event={ev} featured />
            ))}
          </div>
        </section>
      )}

      {/* All Events Grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {hasActiveFilter ? 'Filtrelenmiş Etkinlikler' : 'Tüm Etkinlikler'}
            </h2>
            {eventsQuery.data && (
              <p className="text-sm text-slate-500">
                Toplam {eventsQuery.data.totalCount} etkinlik listeleniyor
              </p>
            )}
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Filtreleri Temizle
            </button>
          )}
        </div>

        {eventsQuery.isLoading ? (
          <PageSkeleton />
        ) : eventsQuery.isError ? (
          <ErrorState
            message={extractProblemMessage(eventsQuery.error)}
            onRetry={() => eventsQuery.refetch()}
          />
        ) : !eventsQuery.data || eventsQuery.data.items.length === 0 ? (
          <EmptyState
            title="Etkinlik bulunamadı"
            description="Arama kriterlerinizi değiştirerek tekrar deneyebilirsiniz."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {eventsQuery.data.items.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>

            {eventsQuery.data.totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  disabled={!eventsQuery.data.hasPreviousPage}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Önceki
                </button>
                <span className="text-sm font-medium text-slate-600">
                  Sayfa {eventsQuery.data.pageNumber} / {eventsQuery.data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={!eventsQuery.data.hasNextPage}
                  onClick={() => setPageNumber((p) => p + 1)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Sonraki
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}