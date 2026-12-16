import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, QrCode, ShieldCheck, XCircle, AlertTriangle, ArrowLeft } from 'lucide-react';
import { ticketsApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { useAuthStore } from '../store/authStore';
import { PageSkeleton } from '../components/States';

export default function TicketVerifyPage() {
  const { code = '' } = useParams<{ code: string }>();
  const queryClient = useQueryClient();
  const role = useAuthStore((s) => s.role);
  const isAdmin = role === 'Admin';
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const infoQuery = useQuery({
    queryKey: ['ticket-verify-info', code],
    queryFn: () => ticketsApi.verifyInfo(code),
    enabled: Boolean(code),
    retry: false,
  });

  const validateMutation = useMutation({
    mutationFn: () => ticketsApi.validate(code),
    onSuccess: (res) => {
      setActionMsg({ type: 'ok', text: res.message || 'Bilet giriş için onaylandı.' });
      queryClient.invalidateQueries({ queryKey: ['ticket-verify-info', code] });
    },
    onError: (err) => {
      setActionMsg({ type: 'err', text: extractProblemMessage(err, 'Bilet onaylanamadı.') });
    },
  });

  if (infoQuery.isLoading) return <PageSkeleton />;

  const info = infoQuery.data;

  return (
    <div className="mx-auto max-w-lg py-6">
      <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Bilet Doğrulama</h1>
            <p className="text-xs text-slate-500">Karekod giriş kontrol ekranı</p>
          </div>
        </div>

        {infoQuery.isError || !info ? (
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <h2 className="text-sm font-semibold text-red-900">Bilet Doğrulanamadı</h2>
                <p className="mt-1 text-sm text-red-700">
                  {extractProblemMessage(infoQuery.error, 'Bu koda ait geçerli bir bilet bulunamadı.')}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div
              className={`flex items-start gap-3 rounded-lg border p-4 ${
                info.isValidForEntry
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : info.status === 'Used'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {info.isValidForEntry ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : info.status === 'Used' ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              )}
              <div>
                <p className="text-sm font-semibold">
                  {info.isValidForEntry
                    ? 'Geçerli Bilet'
                    : info.status === 'Used'
                      ? 'Kullanılmış Bilet'
                      : 'Geçersiz Bilet'}
                </p>
                <p className="mt-0.5 text-xs opacity-90">{info.message}</p>
              </div>
            </div>

            <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-slate-500">Etkinlik</dt>
                <dd className="font-medium text-slate-900">{info.eventTitle}</dd>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-slate-500">Seans Tarihi</dt>
                <dd className="font-medium text-slate-900">
                  {new Date(info.sessionStartTime).toLocaleString('tr-TR')}
                </dd>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-slate-500">Koltuk</dt>
                <dd className="font-semibold text-slate-900">{info.seatLabel}</dd>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <dt className="text-slate-500">Bilet Kodu</dt>
                <dd className="font-mono text-xs text-slate-700">{info.ticketCode}</dd>
              </div>
            </dl>

            {actionMsg && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  actionMsg.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {actionMsg.text}
              </div>
            )}

            {isAdmin && info.isValidForEntry && (
              <button
                type="button"
                disabled={validateMutation.isPending}
                onClick={() => validateMutation.mutate()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {validateMutation.isPending ? 'Onaylanıyor...' : 'Kapı Girişini Onayla (Kullanıldı İşaretle)'}
              </button>
            )}
          </div>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Etkinliklere Dön
          </Link>
        </div>
      </div>
    </div>
  );
}