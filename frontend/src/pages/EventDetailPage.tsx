import { translateStatus } from '../utils/labels';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, Heart, MapPin, Star } from 'lucide-react';
import { eventsApi, favoritesApi, reviewsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { EmptyState, ErrorState, PageSkeleton } from '../components/States';
import { useAuthStore } from '../store/authStore';

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const {
    data: event,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['event', id],
    queryFn: () => eventsApi.getById(id!),
    enabled: Boolean(id),
  });

  const { data: reviewsData } = useQuery({
    queryKey: ['event', id, 'reviews'],
    queryFn: () => reviewsApi.listByEvent(id!),
    enabled: Boolean(id),
  });

  const { data: favorites = [] } = useQuery({
    queryKey: ['favorites'],
    queryFn: favoritesApi.list,
    enabled: Boolean(accessToken),
  });

  const isFavorited = favorites.some((f) => f.eventId === id);

  const toggleFavoriteMutation = useMutation({
    mutationFn: () => (isFavorited ? favoritesApi.remove(id!) : favoritesApi.add(id!)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['favorites'] });
    },
  });

  const createReviewMutation = useMutation({
    mutationFn: () => reviewsApi.create(id!, rating, comment),
    onSuccess: () => {
      setComment('');
      setFeedback('Yorumunuz başarıyla kaydedildi.');
      queryClient.invalidateQueries({ queryKey: ['event', id, 'reviews'] });
    },
    onError: (err) => {
      setFeedback(extractProblemMessage(err, 'Yorum eklenemedi.'));
    },
  });

  if (isLoading) return <PageSkeleton />;
  if (isError || !event) {
    return (
      <ErrorState
        message={extractProblemMessage(error, 'Etkinlik detayı yüklenemedi.')}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-indigo-600 to-violet-600 p-8 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">
                {event.category} &bull; {translateStatus(event.status)}
              </span>
              <h1 className="mt-3 text-3xl font-extrabold">{event.title}</h1>
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-indigo-100">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4" />
                  {event.durationMinutes} dakika
                </span>
                <span>{event.minimumAge > 0 ? `${event.minimumAge}+ Yaş Sınırı` : 'Tüm Yaşlar'}</span>
                {reviewsData && reviewsData.totalReviews > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                    {reviewsData.averageRating.toFixed(1)} ({reviewsData.totalReviews} yorum)
                  </span>
                )}
              </div>
            </div>

            {accessToken && (
              <button
                type="button"
                onClick={() => toggleFavoriteMutation.mutate()}
                disabled={toggleFavoriteMutation.isPending}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  isFavorited
                    ? 'bg-rose-500 text-white hover:bg-rose-600'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Heart className={`h-4 w-4 ${isFavorited ? 'fill-current' : ''}`} />
                {isFavorited ? 'Favorilerde' : 'Favoriye Ekle'}
              </button>
            )}
          </div>
        </div>

        <div className="p-8">
          <h2 className="text-lg font-bold text-slate-900">Etkinlik Hakkında</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
            {event.description}
          </p>
        </div>
      </div>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Oturumlar ve Koltuk Seçimi</h2>
        {event.sessions.length === 0 ? (
          <EmptyState
            title="Henüz oturum bulunmuyor"
            description="Bu etkinlik için yakında yeni oturumlar eklenecektir."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {event.sessions.map((session) => (
              <div
                key={session.sessionId}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Calendar className="h-4 w-4 text-indigo-600" />
                    {new Date(session.startTime).toLocaleString('tr-TR', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {session.venueName} — {session.hallName} ({session.city})
                  </div>
                  <p className="text-sm font-bold text-indigo-600">
                    {session.basePrice.toLocaleString('tr-TR', {
                      style: 'currency',
                      currency: 'TRY',
                    })}{' '}
                    başlangıç
                  </p>
                </div>

                <Link
                  to={`/sessions/${session.sessionId}/seats`}
                  className="mt-4 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 sm:mt-0"
                >
                  Koltuk Seç
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Değerlendirmeler</h2>
          {reviewsData && (
            <span className="text-sm text-slate-500">
              Ortalama: <strong>{reviewsData.averageRating.toFixed(1)}</strong> / 5 (
              {reviewsData.totalReviews} yorum)
            </span>
          )}
        </div>

        {accessToken && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createReviewMutation.mutate();
            }}
            className="space-y-3 rounded-xl bg-slate-50 p-4"
          >
            <div className="flex items-center gap-3">
              <label htmlFor="rating" className="text-sm font-medium text-slate-700">
                Puan:
              </label>
              <select
                id="rating"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} Yıldız
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Etkinlik deneyiminizi paylaşın (tamamlanan ve bilet alınan etkinliklerde geçerlidir)..."
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
              required
            />
            {feedback && <p className="text-xs font-medium text-indigo-700">{feedback}</p>}
            <button
              type="submit"
              disabled={createReviewMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              Yorum Gönder
            </button>
          </form>
        )}

        {reviewsData && reviewsData.reviews.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {reviewsData.reviews.map((rev) => (
              <div key={rev.id} className="py-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{rev.userFullName}</span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-500">
                    <Star className="h-4 w-4 fill-current" />
                    {rev.rating}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{rev.comment}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Bu etkinlik için henüz yorum yapılmamış.</p>
        )}
      </section>
    </div>
  );
}
