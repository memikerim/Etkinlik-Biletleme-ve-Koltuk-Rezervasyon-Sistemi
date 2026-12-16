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
    <div className="mx-auto max-w-3xl space-y-4 pb-8">
      <div>
        <h1 className="text-xl font-semibold text-[#202124]">Profilim & Güvenlik</h1>
        <p className="text-xs text-[#5F6368]">
          Hesap bilgilerinizi görüntüleyin ve şifrenizi güncelleyin.
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
              : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 md:col-span-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-base font-semibold text-[#1A73E8]">
              {(profile.firstName?.[0] ?? profile.email[0]).toUpperCase()}
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[#202124]">
                {profile.firstName} {profile.lastName}
              </h2>
              <span className="inline-block rounded bg-[#E8F0FE] px-2 py-0.5 text-[11px] font-medium text-[#1A73E8]">
                {translateRole(profile.role)}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#E8EAED] pt-3 text-xs text-[#5F6368]">
            <div className="flex items-center gap-2">
              <Mail className="h-3.5 w-3.5" />
              <span className="truncate text-[#202124]">{profile.email}</span>
            </div>
            <div className="flex items-center gap-2">
              <Shield className="h-3.5 w-3.5" />
              <span>Yetki Rolü: {translateRole(profile.role)}</span>
            </div>
            <div className="flex items-center gap-2">
              <User className="h-3.5 w-3.5" />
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
          className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 md:col-span-7"
        >
          <div className="flex items-center gap-1.5">
            <KeyRound className="h-4 w-4 text-[#1A73E8]" />
            <h2 className="text-sm font-semibold text-[#202124]">Şifre Değiştir</h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#5F6368]">Mevcut Şifre</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-md border border-[#DADCE0] bg-white px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#5F6368]">Yeni Şifre</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-md border border-[#DADCE0] bg-white px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#5F6368]">
              Yeni Şifre (Tekrar)
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-md border border-[#DADCE0] bg-white px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
            />
          </div>

          <button
            type="submit"
            disabled={changePasswordMutation.isPending}
            className="w-full rounded-md bg-[#1A73E8] py-2 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
          >
            {changePasswordMutation.isPending ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
          </button>
        </form>
      </div>
    </div>
  );
}
