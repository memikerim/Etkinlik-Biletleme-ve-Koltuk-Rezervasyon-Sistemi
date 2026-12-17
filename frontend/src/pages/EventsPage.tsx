import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  Clock,
  MapPin,
  Search,
  SlidersHorizontal,
  Tag,
  Ticket,
} from 'lucide-react';
import { eventsApi, venuesApi } from '../api/endpoints';
import { EmptyState, ErrorState, PageSkeleton } from '../components/States';
import { AgeRatingBadge } from '../components/AgeRatingBadge';
import { extractProblemMessage } from '../api/client';
import type { EventSummaryDto } from '../types/api';

function isEventCompleted(event: EventSummaryDto, nowMs: number): boolean {
  if (event.status === 'Cancelled') return false;
  if (event.status === 'Completed') return true;
  const startMs = event.nextSessionDate ? new Date(event.nextSessionDate).getTime() : null;
  const endMs = event.nextSessionEndDate
    ? new Date(event.nextSessionEndDate).getTime()
    : startMs !== null
      ? startMs + Math.max(0, event.durationMinutes) * 60_000
      : null;
  return endMs !== null && endMs <= nowMs;
}

function getCalendarDateParts(isoDate?: string | null): { day: string; month: string } | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return null;
  const day = String(date.getDate());
  const month = date
    .toLocaleDateString('tr-TR', { month: 'short' })
    .replace('.', '')
    .toLocaleUpperCase('tr-TR');
  return { day, month };
}

function EventCard({
  event,
  variant = 'default',
}: {
  event: EventSummaryDto;
  variant?: 'default' | 'showcase' | 'compact';
}) {
  const [posterFailed, setPosterFailed] = useState(false);

  const nowMs = Date.now();
  const startMs = event.nextSessionDate ? new Date(event.nextSessionDate).getTime() : null;
  const endMs = event.nextSessionEndDate
    ? new Date(event.nextSessionEndDate).getTime()
    : startMs !== null
      ? startMs + Math.max(0, event.durationMinutes) * 60_000
      : null;

  const isCancelled = event.status === 'Cancelled';
  const isCompleted = isEventCompleted(event, nowMs);
  const isOngoing =
    !isCancelled &&
    !isCompleted &&
    (Boolean(event.isOngoing) ||
      (startMs !== null && endMs !== null && startMs <= nowMs && endMs > nowMs));
  const hasPoster = Boolean(event.posterUrl) && !posterFailed;
  const calendarParts = getCalendarDateParts(event.nextSessionDate);

  const formattedMinPrice =
    typeof event.minPrice === 'number'
      ? new Intl.NumberFormat('tr-TR', {
          style: 'currency',
          currency: 'TRY',
          maximumFractionDigits: 0,
        }).format(event.minPrice)
      : null;

  const calendarBoxClass = isCompleted
    ? 'border-[#DADCE0] bg-[#F1F3F4] text-[#5F6368]'
    : 'border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8]';

  const statusBadge = isCompleted ? (
    <span className="rounded bg-[#F1F3F4] px-2 py-0.5 text-[11px] font-medium text-[#5F6368] ring-1 ring-[#DADCE0]">
      Tamamlandı
    </span>
  ) : isOngoing ? (
    <span className="rounded bg-[#FEF7E0] px-2 py-0.5 text-[11px] font-medium text-[#B06000] ring-1 ring-[#FEEFC3]">
      Devam Ediyor
    </span>
  ) : isCancelled ? (
    <span className="rounded bg-[#FCE8E6] px-2 py-0.5 text-[11px] font-medium text-[#C5221F]">
      İptal Edildi
    </span>
  ) : null;

  const formattedFullDate = event.nextSessionDate
    ? new Date(event.nextSessionDate).toLocaleString('tr-TR', {
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  if (variant === 'compact') {
    return (
      <Link
        to={`/events/${event.id}`}
        className="group flex flex-col justify-between gap-3 rounded-lg border border-[#DADCE0] bg-white p-3.5 transition hover:border-[#1A73E8] hover:shadow-xs"
      >
        <div className="flex items-start gap-3">
          {calendarParts && (
            <div
              className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border ${calendarBoxClass}`}
            >
              <span className="text-base font-bold leading-none">{calendarParts.day}</span>
              <span className="mt-0.5 text-[10px] font-semibold tracking-wider">{calendarParts.month}</span>
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#F8F9FA] px-2 py-0.5 text-[11px] font-medium text-[#202124] ring-1 ring-[#DADCE0]">
                  {event.category}
                </span>
                {statusBadge}
              </div>
              <AgeRatingBadge minimumAge={event.minimumAge} size="sm" />
            </div>
            <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-[#202124] group-hover:text-[#1A73E8]">
              {event.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-[#5F6368]">
              {event.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {event.city}
                </span>
              )}
              {event.sessionCount > 1 && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {event.sessionCount} seans
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {event.durationMinutes} dk
              </span>
            </div>
          </div>

          {hasPoster && (
            <img
              src={event.posterUrl ?? ''}
              alt={event.title}
              className="hidden h-14 w-14 shrink-0 rounded-md border border-[#E8EAED] object-cover sm:block"
              onError={() => setPosterFailed(true)}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#E8EAED] pt-2.5">
          {isCompleted ? (
            <span className="text-xs font-medium text-[#5F6368]">Etkinlik tamamlandı</span>
          ) : isOngoing ? (
            <span className="text-xs font-medium text-[#B06000]">Satış kapandı · Devam ediyor</span>
          ) : isCancelled ? (
            <span className="text-xs font-medium text-[#C5221F]">Satış kapalı</span>
          ) : formattedMinPrice ? (
            <span className="text-xs text-[#5F6368]">
              Başlangıç fiyatı{' '}
              <strong className="text-sm font-semibold text-[#202124]">{formattedMinPrice}</strong>
            </span>
          ) : (
            <span className="text-xs font-medium text-[#137333]">Koltuk seçimi açık</span>
          )}

          {isCompleted || isOngoing || isCancelled ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#202124] transition group-hover:border-[#1A73E8] group-hover:text-[#1A73E8]">
              Etkinliği Gör
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#E8F0FE] px-2.5 py-1 text-xs font-medium text-[#1A73E8] transition group-hover:bg-[#1A73E8] group-hover:text-white">
              <Ticket className="h-3.5 w-3.5" />
              Bilet Al
            </span>
          )}
        </div>
      </Link>
    );
  }

  const isShowcase = variant === 'showcase';

  return (
    <Link
      to={`/events/${event.id}`}
      className={`group flex flex-col overflow-hidden rounded-lg border border-[#DADCE0] bg-white transition hover:border-[#1A73E8] hover:shadow-xs ${
        isShowcase ? '' : 'h-full'
      }`}
    >
      {hasPoster ? (
        <div
          className={`relative w-full overflow-hidden border-b border-[#E8EAED] bg-[#F8F9FA] ${
            isShowcase ? 'h-48' : 'h-36'
          }`}
        >
          <img
            src={event.posterUrl ?? ''}
            alt={event.title}
            className="h-full w-full object-cover"
            onError={() => setPosterFailed(true)}
          />

          <div className="absolute left-3 top-2.5 flex items-center gap-1.5">
            <span className="rounded bg-white/95 px-2 py-0.5 text-[11px] font-medium text-[#202124] ring-1 ring-[#DADCE0]">
              {event.category}
            </span>
            {statusBadge}
          </div>

          <div className="absolute right-3 top-2.5">
            <AgeRatingBadge minimumAge={event.minimumAge} size="sm" />
          </div>
        </div>
      ) : (
        <div className="flex h-11 items-center justify-between gap-2 border-b border-[#E8EAED] bg-[#F8F9FA] px-4">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-[#202124] ring-1 ring-[#DADCE0]">
              {event.category}
            </span>
            {statusBadge}
          </div>
          <AgeRatingBadge minimumAge={event.minimumAge} size="sm" />
        </div>
      )}

      <div className={`flex flex-1 flex-col justify-between ${isShowcase ? 'gap-4 p-4 sm:p-5' : 'p-4'}`}>
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            {calendarParts && (
              <div
                className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg border ${calendarBoxClass}`}
              >
                <span className="text-base font-bold leading-none">{calendarParts.day}</span>
                <span className="mt-0.5 text-[10px] font-semibold tracking-wider">{calendarParts.month}</span>
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h3
                className={`line-clamp-2 font-semibold text-[#202124] group-hover:text-[#1A73E8] ${
                  isShowcase ? 'text-lg' : 'text-base'
                }`}
              >
                {event.title}
              </h3>
              {event.city && (
                <p className="mt-1 inline-flex items-center gap-1 truncate text-xs text-[#5F6368]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{event.city}</span>
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#5F6368]">
                {event.sessionCount > 1 && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {event.sessionCount} seans
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {event.durationMinutes} dk
                </span>
              </div>
            </div>
          </div>

          {isShowcase && formattedFullDate && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2 text-xs text-[#5F6368]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#202124]">
                <Calendar className="h-3.5 w-3.5 text-[#1A73E8]" />
                {formattedFullDate}
              </span>
              {event.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#5F6368]" />
                  {event.city}
                </span>
              )}
            </div>
          )}
        </div>

        <div
          className={`flex items-center justify-between gap-2 border-t border-[#E8EAED] pt-3 ${
            isShowcase ? '' : 'mt-3.5'
          }`}
        >
          {isCompleted ? (
            <span className="text-xs font-medium text-[#5F6368]">Etkinlik tamamlandı</span>
          ) : isOngoing ? (
            <span className="text-xs font-medium text-[#B06000]">Satış kapandı · Devam ediyor</span>
          ) : isCancelled ? (
            <span className="text-xs font-medium text-[#C5221F]">Satış kapalı</span>
          ) : formattedMinPrice ? (
            <span className="text-xs text-[#5F6368]">
              Başlangıç fiyatı{' '}
              <strong className="text-sm font-semibold text-[#202124]">{formattedMinPrice}</strong>
            </span>
          ) : (
            <span className="text-xs font-medium text-[#137333]">Koltuk seçimi açık</span>
          )}

          {isCompleted || isOngoing || isCancelled ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-xs font-medium text-[#202124] transition group-hover:border-[#1A73E8] group-hover:text-[#1A73E8]">
              Etkinliği Gör
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#E8F0FE] px-2.5 py-1 text-xs font-medium text-[#1A73E8] transition group-hover:bg-[#1A73E8] group-hover:text-white">
              <Ticket className="h-3.5 w-3.5" />
              Bilet Al
            </span>
          )}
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
  const [statusFilter, setStatusFilter] = useState('');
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
  const upcomingPopularEvents = popularEvents.filter(
    (ev) =>
      ev.status !== 'Completed' &&
      ev.status !== 'Cancelled' &&
      !isEventCompleted(ev, Date.now()) &&
      Boolean(ev.nextSessionDate) &&
      new Date(ev.nextSessionDate!).getTime() > Date.now(),
  );

  const rawEvents = eventsQuery.data?.items ?? [];
  const nowMsForList = Date.now();
  const filteredEvents =
    !statusFilter || statusFilter === 'Published'
      ? rawEvents.filter((ev) => ev.status !== 'Cancelled' && !isEventCompleted(ev, nowMsForList))
      : rawEvents;
  const displayedEvents =
    sortOption === 'createdAt:desc'
      ? [...filteredEvents].sort((a, b) => {
          const aCompleted = isEventCompleted(a, nowMsForList) ? 1 : 0;
          const bCompleted = isEventCompleted(b, nowMsForList) ? 1 : 0;
          return aCompleted - bCompleted;
        })
      : filteredEvents;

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
      statusFilter !== '' ||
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
    setStatusFilter('');
    setSortOption('createdAt:desc');
    setPageNumber(1);
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Compact Search & Filter Panel */}
      <section className="rounded-lg border border-[#DADCE0] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-[#202124]">Etkinlikler</h1>
            <p className="text-xs text-[#5F6368]">
              Gerçek zamanlı koltuk durumu ile etkinlik arayın, koltuğunuzu seçin ve QR bilet alın.
            </p>
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-[#1A73E8] hover:bg-[#E8F0FE]"
            >
              Filtreleri Temizle
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPageNumber(1);
              }}
              aria-label="Etkinlik ara"
              placeholder="Etkinlik, sanatçı veya konser ara..."
              className="w-full rounded-md border border-[#DADCE0] bg-white py-2 pl-9 pr-3 text-sm text-[#202124] outline-none transition focus:border-[#1A73E8]"
            />
          </div>

          <div className="relative sm:col-span-3">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
            <select
              aria-label="Şehir filtresi"
              value={selectedCity}
              onChange={(e) => {
                setSelectedCity(e.target.value);
                setPageNumber(1);
              }}
              className="w-full appearance-none rounded-md border border-[#DADCE0] bg-white py-2 pl-9 pr-3 text-sm text-[#202124] outline-none transition focus:border-[#1A73E8]"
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
            <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
            <select
              aria-label="Kategori filtresi"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setPageNumber(1);
              }}
              className="w-full appearance-none rounded-md border border-[#DADCE0] bg-white py-2 pl-9 pr-3 text-sm text-[#202124] outline-none transition focus:border-[#1A73E8]"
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
              className={`flex w-full items-center justify-center gap-1.5 rounded-md border py-2 text-sm font-medium transition ${
                showAdvanced
                  ? 'border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8]'
                  : 'border-[#DADCE0] bg-white text-[#202124] hover:bg-[#F8F9FA]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filtreler
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-[#E8EAED] pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Başlangıç Tarihi</label>
              <input
                type="date"
                value={startDateFrom}
                onChange={(e) => {
                  setStartDateFrom(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Bitiş Tarihi</label>
              <input
                type="date"
                value={startDateTo}
                onChange={(e) => {
                  setStartDateTo(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Min. Fiyat (₺)</label>
              <input
                type="number"
                min={0}
                placeholder="0"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Maks. Fiyat (₺)</label>
              <input
                type="number"
                min={0}
                placeholder="5000"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Mekân</label>
              <select
                value={selectedVenueId}
                onChange={(e) => {
                  setSelectedVenueId(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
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
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Organizatör</label>
              <select
                value={selectedOrganizerId}
                onChange={(e) => {
                  setSelectedOrganizerId(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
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
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Yaş Sınırı</label>
              <select
                value={maxMinimumAge}
                onChange={(e) => {
                  setMaxMinimumAge(e.target.value);
                  setPageNumber(1);
                }}
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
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
              <label className="mb-1 block text-xs font-medium text-[#5F6368]">Satış Durumu / Sıralama</label>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  aria-label="Satış durumu filtresi"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPageNumber(1);
                  }}
                  className="w-full rounded-md border border-[#DADCE0] bg-white px-2 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
                >
                  <option value="">Aktif (Varsayılan)</option>
                  <option value="Published">Yayında</option>
                  <option value="Completed">Tamamlanan</option>
                  <option value="Cancelled">İptal</option>
                </select>
                <select
                  value={sortOption}
                  onChange={(e) => {
                    setSortOption(e.target.value);
                    setPageNumber(1);
                  }}
                  className="w-full rounded-md border border-[#DADCE0] bg-white px-2 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
                >
                  <option value="createdAt:desc">En Yeni</option>
                  <option value="startDate:asc">Yakın Tarih</option>
                  <option value="price:asc">Fiyat Artan</option>
                  <option value="price:desc">Fiyat Azalan</option>
                  <option value="title:asc">İsim (A-Z)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {categories.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('');
                setPageNumber(1);
              }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                selectedCategory === ''
                  ? 'border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8]'
                  : 'border-[#DADCE0] bg-white text-[#5F6368] hover:bg-[#F8F9FA]'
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
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  selectedCategory === cat
                    ? 'border-[#D2E3FC] bg-[#E8F0FE] text-[#1A73E8]'
                    : 'border-[#DADCE0] bg-white text-[#5F6368] hover:bg-[#F8F9FA]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Popular Showcase */}
      {!hasActiveFilter && upcomingPopularEvents.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#202124]">Öne Çıkan Etkinlikler</h2>
            <span className="text-xs text-[#5F6368]">Yaklaşan popüler seanslar</span>
          </div>
          {upcomingPopularEvents.length === 1 ? (
            <div className="max-w-2xl">
              <EventCard event={upcomingPopularEvents[0]} variant="showcase" />
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <EventCard event={upcomingPopularEvents[0]} variant="showcase" />
              </div>
              <div className="flex flex-col gap-3 lg:col-span-5">
                {upcomingPopularEvents.slice(1, 3).map((ev) => (
                  <EventCard key={ev.id} event={ev} variant="compact" />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* All Events Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#202124]">
            {hasActiveFilter ? 'Filtrelenmiş Etkinlikler' : 'Tüm Etkinlikler'}
          </h2>
          {eventsQuery.data && (
            <span className="text-xs text-[#5F6368]">
              Toplam {eventsQuery.data.totalCount} etkinlik
            </span>
          )}
        </div>

        {eventsQuery.isLoading ? (
          <PageSkeleton />
        ) : eventsQuery.isError ? (
          <ErrorState
            message={extractProblemMessage(eventsQuery.error)}
            onRetry={() => eventsQuery.refetch()}
          />
        ) : !eventsQuery.data || displayedEvents.length === 0 ? (
          <EmptyState
            title="Etkinlik bulunamadı"
            description="Arama kriterlerinizi değiştirerek tekrar deneyebilirsiniz."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {displayedEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>

            {eventsQuery.data.totalPages > 1 && (
              <div className="flex items-center justify-between rounded-lg border border-[#DADCE0] bg-white px-4 py-2.5 text-xs">
                <span className="text-[#5F6368]">
                  Sayfa <strong className="text-[#202124]">{eventsQuery.data.pageNumber}</strong> /{' '}
                  {eventsQuery.data.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!eventsQuery.data.hasPreviousPage}
                    onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                    className="rounded-md border border-[#DADCE0] bg-white px-3 py-1.5 font-medium text-[#202124] hover:bg-[#F8F9FA] disabled:opacity-40"
                  >
                    Önceki
                  </button>
                  <button
                    type="button"
                    disabled={!eventsQuery.data.hasNextPage}
                    onClick={() => setPageNumber((p) => p + 1)}
                    className="rounded-md border border-[#DADCE0] bg-white px-3 py-1.5 font-medium text-[#202124] hover:bg-[#F8F9FA] disabled:opacity-40"
                  >
                    Sonraki
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
