import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, KeyRound, Mail, Shield, User, XCircle } from 'lucide-react';
import { authApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { ErrorState, PageSkeleton } from '../components/States';
import { translateRole } from '../utils/labels';

export default function ProfilePage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: authApi.me,
  });

  const changePasswordMutation = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Şifreniz başarıyla güncellendi.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 6) {
      setFeedback({ type: 'err', text: 'Yeni şifre en az 6 karakter olmalıdır.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'Yeni şifreler birbiriyle eşleşmiyor.' });
      return;
    }
    changePasswordMutation.mutate();
  };

  if (meQuery.isLoading) return <PageSkeleton />;
  if (meQuery.isError || !meQuery.data) {
    return (
      <ErrorState
        message={extractProblemMessage(meQuery.error)}
        onRetry={() => meQuery.refetch()}
      />
    );
  }

  const profile = meQuery.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Profilim & Güvenlik
        </h1>
        <p className="text-sm text-slate-500">
          Hesap bilgilerinizi görüntüleyin ve şifrenizi güncelleyin.
        </p>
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
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs md:col-span-5">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-lg font-extrabold text-indigo-700">
              {(profile.firstName?.[0] ?? profile.email[0]).toUpperCase()}
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {profile.firstName} {profile.lastName}
              </h2>
              <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {translateRole(profile.role)}
              </span>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
            <div className="flex items-center gap-2.5 text-slate-600">
              <Mail className="h-4 w-4 text-slate-400" />
              <span className="truncate">{profile.email}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600">
              <Shield className="h-4 w-4 text-slate-400" />
              <span>Yetki Rolü: {translateRole(profile.role)}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-600">
              <User className="h-4 w-4 text-slate-400" />
              <span>
                Kayıt:{' '}
                {new Date(profile.createdAt).toLocaleDateString('tr-TR', {
                  dateStyle: 'long',
                })}
              </span>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs md:col-span-7"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">Şifre Değiştir</h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Mevcut Şifre</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Yeni Şifre</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Yeni Şifre (Tekrar)
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
          >
            {changePasswordMutation.isPending ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
          </button>
        </form>
      </div>
    </div>
  );
}