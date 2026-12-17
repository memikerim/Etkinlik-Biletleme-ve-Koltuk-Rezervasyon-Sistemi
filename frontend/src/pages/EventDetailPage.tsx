import { translateStatus } from '../utils/labels';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Clock, Heart, MapPin, Star } from 'lucide-react';
import { eventsApi, favoritesApi, reviewsApi, ticketsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { EmptyState, ErrorState, PageSkeleton } from '../components/States';
import { AgeRatingBadge } from '../components/AgeRatingBadge';
import { useAuthStore } from '../store/authStore';

function StarRatingDisplay({
  rating,
  size = 'md',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`5 üzerinden ${rating.toFixed(1)} yıldız`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const fillPercent = Math.max(0, Math.min(100, (rating - (star - 1)) * 100));
        return (
          <span key={star} className={`relative inline-block ${iconClass}`}>
            <Star className={`${iconClass} text-[#DADCE0]`} />
            {fillPercent > 0 && (
              <span
                className="absolute inset-0 overflow-hidden"
                style={{ width: `${fillPercent}%` }}
              >
                <Star className={`${iconClass} fill-[#FBBC04] text-[#FBBC04]`} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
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

  const { data: myTickets = [] } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: ticketsApi.myTickets,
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
      setRating(5);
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

  const activeRating = hoverRating ?? rating;
  const nowMs = Date.now();
  const hasFinishedSession = event.sessions.some((s) => new Date(s.endTime).getTime() <= nowMs);
  const hasUpcomingSession = event.sessions.some((s) => new Date(s.startTime).getTime() > nowMs);
  const hasOngoingSession = event.sessions.some((s) => {
    const start = new Date(s.startTime).getTime();
    const end = new Date(s.endTime).getTime();
    return start <= nowMs && end > nowMs;
  });
  const isEventCompleted =
    event.status === 'Completed' ||
    (event.status === 'Published' &&
      event.sessions.length > 0 &&
      event.sessions.every((s) => new Date(s.endTime).getTime() <= nowMs));
  const isEventOngoing =
    !isEventCompleted &&
    event.status === 'Published' &&
    hasOngoingSession &&
    !hasUpcomingSession;
  const statusBadgeLabel = isEventCompleted
    ? translateStatus('Completed')
    : isEventOngoing
      ? 'Devam Ediyor'
      : translateStatus(event.status);
  const hasEligibleTicket = myTickets.some(
    (t) => t.eventTitle === event.title && (t.status === 'Active' || t.status === 'Used'),
  );
  const canSubmitReview = Boolean(accessToken) && (isEventCompleted || hasFinishedSession) && hasEligibleTicket;

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8EAED] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#E8F0FE] px-2.5 py-0.5 text-xs font-medium text-[#1A73E8]">
                {event.category}
              </span>
              <span
                className={`rounded px-2.5 py-0.5 text-xs font-medium ${
                  isEventOngoing
                    ? 'bg-[#FEF7E0] text-[#B06000]'
                    : 'bg-[#F1F3F4] text-[#5F6368]'
                }`}
              >
                {statusBadgeLabel}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold text-[#202124]">{event.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#5F6368]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {event.durationMinutes} dakika
              </span>
              <AgeRatingBadge minimumAge={event.minimumAge} size="md" showLabel />
              {reviewsData && reviewsData.totalReviews > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <StarRatingDisplay rating={reviewsData.averageRating} size="sm" />
                  <span>
                    {reviewsData.averageRating.toFixed(1)} ({reviewsData.totalReviews} yorum)
                  </span>
                </span>
              )}
            </div>
          </div>

          {accessToken && (
            <button
              type="button"
              onClick={() => toggleFavoriteMutation.mutate()}
              disabled={toggleFavoriteMutation.isPending}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                isFavorited
                  ? 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
                  : 'border-[#DADCE0] bg-white text-[#202124] hover:bg-[#F8F9FA]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${isFavorited ? 'fill-current' : ''}`} />
              {isFavorited ? 'Favorilerde' : 'Favoriye Ekle'}
            </button>
          )}
        </div>

        <div className="pt-4">
          <h2 className="text-sm font-semibold text-[#202124]">Etkinlik Hakkında</h2>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[#5F6368]">
            {event.description}
          </p>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#202124]">Oturumlar ve Koltuk Seçimi</h2>
        {event.sessions.length === 0 ? (
          <EmptyState
            title="Henüz oturum bulunmuyor"
            description="Bu etkinlik için yakında yeni oturumlar eklenecektir."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {event.sessions.map((session) => {
              const sessionStartMs = new Date(session.startTime).getTime();
              const sessionEndMs = new Date(session.endTime).getTime();
              const isSessionCompleted =
                event.status === 'Completed' ||
                event.status === 'Cancelled' ||
                sessionEndMs <= nowMs;
              const isSessionOngoing =
                !isSessionCompleted && sessionStartMs <= nowMs && sessionEndMs > nowMs;

              return (
                <div
                  key={session.sessionId}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[#DADCE0] bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[#202124]">
                      <Calendar
                        className={`h-4 w-4 ${
                          isSessionCompleted
                            ? 'text-[#5F6368]'
                            : isSessionOngoing
                              ? 'text-[#B06000]'
                              : 'text-[#1A73E8]'
                        }`}
                      />
                      {new Date(session.startTime).toLocaleString('tr-TR', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#5F6368]">
                      <MapPin className="h-3.5 w-3.5" />
                      {session.venueName} — {session.hallName} ({session.city})
                    </div>
                    <p
                      className={`text-sm font-semibold ${
                        isSessionCompleted
                          ? 'text-[#5F6368]'
                          : isSessionOngoing
                            ? 'text-[#B06000]'
                            : 'text-[#1A73E8]'
                      }`}
                    >
                      {session.basePrice.toLocaleString('tr-TR', {
                        style: 'currency',
                        currency: 'TRY',
                      })}{' '}
                      <span className="text-xs font-normal text-[#5F6368]">başlangıç</span>
                    </p>
                  </div>

                  {isSessionCompleted ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-not-allowed items-center justify-center rounded-md border border-[#DADCE0] bg-[#F1F3F4] px-4 py-2 text-xs font-medium text-[#5F6368]"
                    >
                      Seans Tamamlandı
                    </button>
                  ) : isSessionOngoing ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex cursor-not-allowed items-center justify-center rounded-md border border-[#FEEFC3] bg-[#FEF7E0] px-4 py-2 text-xs font-medium text-[#B06000]"
                    >
                      Satış Kapandı · Devam Ediyor
                    </button>
                  ) : (
                    <Link
                      to={`/sessions/${session.sessionId}/seats`}
                      className="inline-flex items-center justify-center rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0]"
                    >
                      Koltuk Seç
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#202124]">Değerlendirmeler</h2>
          {reviewsData && (
            <div className="flex items-center gap-2 text-xs text-[#5F6368]">
              <StarRatingDisplay rating={reviewsData.averageRating} />
              <span>
                <strong className="text-[#202124]">{reviewsData.averageRating.toFixed(1)}</strong> / 5 (
                {reviewsData.totalReviews} yorum)
              </span>
            </div>
          )}
        </div>

        {canSubmitReview ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createReviewMutation.mutate();
            }}
            className="space-y-2.5 rounded-md border border-[#E8EAED] bg-[#F8F9FA] p-3.5"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-[#202124]">Puanınız:</span>
              <div
                className="flex items-center gap-0.5"
                role="radiogroup"
                aria-label="Yıldız puanı seçin"
                onMouseLeave={() => setHoverRating(null)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = star <= activeRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`${star} yıldız`}
                      onMouseEnter={() => setHoverRating(star)}
                      onClick={() => setRating(star)}
                      className="rounded p-0.5 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          isFilled
                            ? 'fill-[#FBBC04] text-[#FBBC04]'
                            : 'text-[#DADCE0] hover:text-[#FBBC04]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-medium text-[#5F6368]">{activeRating} / 5</span>
            </div>
            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Etkinlik deneyiminizi paylaşın..."
              className="w-full rounded-md border border-[#DADCE0] bg-white p-2.5 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              required
            />
            {feedback && <p className="text-xs font-medium text-[#1A73E8]">{feedback}</p>}
            <button
              type="submit"
              disabled={createReviewMutation.isPending}
              className="rounded-md bg-[#1A73E8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-60"
            >
              Yorum Gönder
            </button>
          </form>
        ) : accessToken ? (
          <p className="rounded-md bg-[#F8F9FA] px-3 py-2.5 text-xs text-[#5F6368]">
            {!isEventCompleted
              ? 'Değerlendirme yapabilmek için etkinliğin tamamlanmış olması gerekir.'
              : 'Yalnızca bu etkinlik için geçerli bileti bulunan kullanıcılar değerlendirme yapabilir.'}
          </p>
        ) : null}

        {reviewsData && reviewsData.reviews.length > 0 ? (
          <div className="divide-y divide-[#E8EAED]">
            {reviewsData.reviews.map((rev) => (
              <div key={rev.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#202124]">{rev.userFullName}</span>
                  <div className="flex items-center gap-1.5">
                    <StarRatingDisplay rating={rev.rating} size="sm" />
                    <span className="text-xs text-[#5F6368]">{rev.rating}/5</span>
                  </div>
                </div>
                <p className="mt-1 text-sm text-[#5F6368]">{rev.comment}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#5F6368]">Bu etkinlik için henüz yorum yapılmamış.</p>
        )}
      </section>
    </div>
  );
}
