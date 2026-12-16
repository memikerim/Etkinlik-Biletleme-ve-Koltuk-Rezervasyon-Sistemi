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
    <div className="mx-auto max-w-sm py-6">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-6">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold text-[#202124]">Şifremi Unuttum</h1>
          <p className="mt-1 text-xs text-[#5F6368]">Sıfırlama bağlantısı için e-postanızı girin.</p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-2 text-xs text-[#C5221F]"
          >
            {errorMsg}
          </div>
        )}
        {resultMessage && (
          <div className="mb-4 rounded-md border border-[#CEEAD6] bg-[#E6F4EA] p-3 text-xs text-[#137333]">
            <p>{resultMessage}</p>
            {devToken && (
              <p className="mt-1.5 break-all font-mono text-[11px]">
                Geliştirme Token: <strong>{devToken}</strong>
              </p>
            )}
            <Link to="/reset-password" className="mt-2 inline-block font-medium underline">
              Şifre sıfırlama ekranına git &rarr;
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-[#5F6368]">
              E-posta
            </label>
            <input
              id="email"
              type="email"
              {...register('email')}
              className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
            />
            {errors.email && <p className="mt-1 text-xs text-[#C5221F]">{errors.email.message}</p>}
          </div>
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-md bg-[#1A73E8] py-2 text-sm font-medium text-white hover:bg-[#1557B0] disabled:opacity-60"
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
    <div className="mx-auto max-w-sm py-6">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-6">
        <h1 className="mb-4 text-center text-xl font-semibold text-[#202124]">Şifre Sıfırla</h1>
        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-2 text-xs text-[#C5221F]"
          >
            {errorMsg}
          </div>
        )}
        {success ? (
          <div className="rounded-md border border-[#CEEAD6] bg-[#E6F4EA] p-3.5 text-center text-xs text-[#137333]">
            Şifreniz başarıyla güncellendi.{' '}
            <Link to="/login" className="font-medium underline">
              Giriş yap
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-[#5F6368]">
                E-posta
              </label>
              <input
                id="email"
                type="email"
                {...register('email')}
                className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              />
              {errors.email && <p className="mt-1 text-xs text-[#C5221F]">{errors.email.message}</p>}
            </div>
            <div>
              <label htmlFor="token" className="block text-xs font-medium text-[#5F6368]">
                Sıfırlama Tokenı
              </label>
              <input
                id="token"
                {...register('token')}
                className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              />
              {errors.token && <p className="mt-1 text-xs text-[#C5221F]">{errors.token.message}</p>}
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-xs font-medium text-[#5F6368]">
                Yeni Şifre
              </label>
              <input
                id="newPassword"
                type="password"
                {...register('newPassword')}
                className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              />
              {errors.newPassword && (
                <p className="mt-1 text-xs text-[#C5221F]">{errors.newPassword.message}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-md bg-[#1A73E8] py-2 text-sm font-medium text-white hover:bg-[#1557B0] disabled:opacity-60"
            >
              {isSubmitting ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
