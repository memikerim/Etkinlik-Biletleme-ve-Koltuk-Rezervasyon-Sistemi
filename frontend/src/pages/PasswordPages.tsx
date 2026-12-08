import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound } from 'lucide-react';
import { authApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';

const forgotSchema = z.object({
  email: z.string().email('Geçerli bir e-posta adresi girin.'),
});

const resetSchema = z.object({
  email: z.string().email('Geçerli bir e-posta adresi girin.'),
  token: z.string().min(4, 'Sıfırlama kodu gereklidir.'),
  newPassword: z.string().min(6, 'Yeni şifre en az 6 karakter olmalıdır.'),
});

export function ForgotPasswordPage() {
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: z.infer<typeof forgotSchema>) => {
    setErrorMsg(null);
    setResultMessage(null);
    try {
      const res = await authApi.forgotPassword(values.email);
      setResultMessage(res.message);
      setDevToken(res.devResetToken ?? null);
    } catch (error) {
      setErrorMsg(extractProblemMessage(error));
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <KeyRound className="mx-auto mb-3 h-10 w-10 text-indigo-600" />
          <h1 className="text-2xl font-bold text-slate-900">Şifremi Unuttum</h1>
          <p className="mt-1 text-sm text-slate-500">Sıfırlama bağlantısı için e-postanızı girin.</p>
        </div>

        {errorMsg && (
          <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}
        {resultMessage && (
          <div className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            <p>{resultMessage}</p>
            {devToken && (
              <p className="mt-2 break-all font-mono text-xs">
                Geliştirme Token: <strong>{devToken}</strong>
              </p>
            )}
            <Link to="/reset-password" className="mt-2 inline-block font-semibold underline">
              Şifre sıfırlama ekranına git &rarr;
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              E-posta
            </label>
            <input
              id="email"
              type="email"
              {...register('email')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {isSubmitting ? 'Gönderiliyor...' : 'Sıfırlama Kodu Gönder'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
  });

  const onSubmit = async (values: z.infer<typeof resetSchema>) => {
    setErrorMsg(null);
    try {
      await authApi.resetPassword(values);
      setSuccess(true);
    } catch (error) {
      setErrorMsg(extractProblemMessage(error));
    }
  };

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="mb-4 text-center text-2xl font-bold text-slate-900">Şifre Sıfırla</h1>
        {errorMsg && (
          <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {errorMsg}
          </div>
        )}
        {success ? (
          <div className="rounded-lg bg-emerald-50 p-4 text-center text-sm text-emerald-800">
            Şifreniz başarıyla güncellendi.{' '}
            <Link to="/login" className="font-semibold underline">
              Giriş yap
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                E-posta
              </label>
              <input
                id="email"
                type="email"
                {...register('email')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <label htmlFor="token" className="block text-sm font-medium text-slate-700">
                Sıfırlama Tokenı
              </label>
              <input
                id="token"
                {...register('token')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.token && <p className="mt-1 text-xs text-red-600">{errors.token.message}</p>}
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-sm font-medium text-slate-700">
                Yeni Şifre
              </label>
              <input
                id="newPassword"
                type="password"
                {...register('newPassword')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.newPassword && (
                <p className="mt-1 text-xs text-red-600">{errors.newPassword.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
