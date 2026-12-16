import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import { authApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { useAuthStore } from '../store/authStore';

const registerSchema = z.object({
  firstName: z.string().min(2, 'Ad en az 2 karakter olmalıdır.'),
  lastName: z.string().min(2, 'Soyad en az 2 karakter olmalıdır.'),
  email: z.string().email('Geçerli bir e-posta adresi girin.'),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalıdır.'),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const response = await authApi.register(values);
      setAuth(response);
      navigate('/', { replace: true });
    } catch (error) {
      setServerError(extractProblemMessage(error, 'Kayıt işlemi başarısız oldu.'));
    }
  };

  return (
    <div className="mx-auto max-w-sm py-6">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-6">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
            <UserPlus className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold text-[#202124]">Hesap Oluştur</h1>
          <p className="mt-1 text-xs text-[#5F6368]">Hemen üye ol ve etkinliklere katıl</p>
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="firstName" className="block text-xs font-medium text-[#5F6368]">
                Ad
              </label>
              <input
                id="firstName"
                {...register('firstName')}
                className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              />
              {errors.firstName && (
                <p className="mt-1 text-xs text-[#C5221F]">{errors.firstName.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="lastName" className="block text-xs font-medium text-[#5F6368]">
                Soyad
              </label>
              <input
                id="lastName"
                {...register('lastName')}
                className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
              />
              {errors.lastName && (
                <p className="mt-1 text-xs text-[#C5221F]">{errors.lastName.message}</p>
              )}
            </div>
          </div>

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
            <label htmlFor="password" className="block text-xs font-medium text-[#5F6368]">
              Şifre
            </label>
            <input
              id="password"
              type="password"
              {...register('password')}
              className="mt-1 w-full rounded-md border border-[#DADCE0] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1A73E8]"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-[#C5221F]">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-md bg-[#1A73E8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1557B0] disabled:opacity-60"
          >
            {isSubmitting ? 'Kaydediliyor...' : 'Kayıt Ol'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#5F6368]">
          Zaten hesabın var mı?{' '}
          <Link to="/login" className="font-medium text-[#1A73E8] hover:underline">
            Giriş Yap
          </Link>
        </p>
      </div>
    </div>
  );
}
