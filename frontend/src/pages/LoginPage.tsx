import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LogIn } from 'lucide-react';
import { authApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { useAuthStore } from '../store/authStore';

const loginSchema = z.object({
  email: z.string().email('Geçerli bir e-posta adresi girin.'),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalıdır.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [serverError, setServerError] = useState<string | null>(null);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const response = await authApi.login(values);
      setAuth(response);
      navigate(from, { replace: true });
    } catch (error) {
      setServerError(extractProblemMessage(error, 'Giriş yapılamadı.'));
    }
  };

  return (
    <div className="mx-auto max-w-sm py-6">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-6">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
            <LogIn className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold text-[#202124]">Giriş Yap</h1>
          <p className="mt-1 text-xs text-[#5F6368]">Biletliyoz hesabınıza devam edin</p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-[#FAD2CF] bg-[#FCE8E6] px-3 py-2 text-xs text-[#C5221F]"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
          <div>
            <label htmlFor="email" className="block text-xs font-medium text-[#5F6368]">
              E-posta
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              placeholder="ornek@ticketing.com"
            />
            {errors.email && <p className="mt-1 text-xs text-[#C5221F]">{errors.email.message}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-xs font-medium text-[#5F6368]">
                Şifre
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-[#1A73E8] hover:underline">
                Şifremi unuttum
              </Link>
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
              className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              placeholder="••••••••"
            />
            {errors.password && <p className="mt-1 text-xs text-[#C5221F]">{errors.password.message}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-md bg-[#1A73E8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1557B0] disabled:opacity-60"
          >
            {isSubmitting ? 'Giriş yapılıyor...' : 'Giriş Yap'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#5F6368]">
          Hesabın yok mu?{' '}
          <Link to="/register" className="font-medium text-[#1A73E8] hover:underline">
            Kayıt Ol
          </Link>
        </p>

        <div className="mt-4 rounded-md border border-[#E8EAED] bg-[#F8F9FA] p-2.5 text-xs text-[#5F6368]">
          <p className="font-medium text-[#202124]">Demo Müşteri Hesabı:</p>
          <p>user@ticketing.com / User123!</p>
        </div>
      </div>
    </div>
  );
}
