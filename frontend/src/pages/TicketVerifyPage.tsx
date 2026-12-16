import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, QrCode, ShieldCheck, XCircle } from 'lucide-react';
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
    <div className="mx-auto max-w-md py-4">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-5">
        <div className="flex items-center gap-3 border-b border-[#E8EAED] pb-3.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#E8F0FE] text-[#1A73E8]">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-[#202124]">Bilet Doğrulama</h1>
            <p className="text-xs text-[#5F6368]">Karekod giriş kontrol ekranı</p>
          </div>
        </div>

        {infoQuery.isError || !info ? (
          <div className="mt-4 rounded-md border border-[#FAD2CF] bg-[#FCE8E6] p-3.5">
            <div className="flex items-start gap-2.5">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C5221F]" />
              <div>
                <h2 className="text-xs font-semibold text-[#C5221F]">Bilet Doğrulanamadı</h2>
                <p className="mt-0.5 text-xs text-[#C5221F]">
                  {extractProblemMessage(infoQuery.error, 'Bu koda ait geçerli bir bilet bulunamadı.')}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            <div
              className={`flex items-start gap-2.5 rounded-md border p-3.5 ${
                info.isValidForEntry
                  ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
                  : info.status === 'Used'
                    ? 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000]'
                    : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
              }`}
            >
              {info.isValidForEntry ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : info.status === 'Used' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div>
                <p className="text-xs font-semibold">
                  {info.isValidForEntry
                    ? 'Geçerli Bilet'
                    : info.status === 'Used'
                      ? 'Kullanılmış Bilet'
                      : 'Geçersiz Bilet'}
                </p>
                <p className="mt-0.5 text-xs">{info.message}</p>
              </div>
            </div>

            <dl className="divide-y divide-[#E8EAED] rounded-md border border-[#DADCE0] text-xs">
              <div className="flex justify-between px-3.5 py-2">
                <dt className="text-[#5F6368]">Etkinlik</dt>
                <dd className="font-medium text-[#202124]">{info.eventTitle}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <dt className="text-[#5F6368]">Seans Tarihi</dt>
                <dd className="font-medium text-[#202124]">
                  {new Date(info.sessionStartTime).toLocaleString('tr-TR')}
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <dt className="text-[#5F6368]">Koltuk</dt>
                <dd className="font-semibold text-[#202124]">{info.seatLabel}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2">
                <dt className="text-[#5F6368]">Bilet Kodu</dt>
                <dd className="font-mono text-[#5F6368]">{info.ticketCode}</dd>
              </div>
            </dl>

            {actionMsg && (
              <div
                className={`rounded-md border px-3 py-2 text-xs font-medium ${
                  actionMsg.type === 'ok'
                    ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
                    : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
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
                className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                {validateMutation.isPending ? 'Onaylanıyor...' : 'Kapı Girişini Onayla (Kullanıldı İşaretle)'}
              </button>
            )}
          </div>
        )}

        <div className="mt-4 border-t border-[#E8EAED] pt-3.5">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1A73E8] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Etkinliklere Dön
          </Link>
        </div>
      </div>
    </div>
  );
}
