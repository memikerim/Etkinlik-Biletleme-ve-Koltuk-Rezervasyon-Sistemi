import { Link } from 'react-router-dom';
import { Clock, ShieldAlert } from 'lucide-react';

export function UnauthorizedPage() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="rounded-2xl border border-amber-200 bg-white p-8 shadow-sm">
        <ShieldAlert className="mx-auto mb-3 h-12 w-12 text-amber-500" />
        <h1 className="text-2xl font-bold text-slate-900">Yetkisiz Erişim</h1>
        <p className="mt-2 text-sm text-slate-600">
          Bu sayfayı görüntülemek için gerekli rol yetkisine sahip değilsiniz.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Ana Sayfaya Dön
        </Link>
      </div>
    </div>
  );
}

export function SessionExpiredPage() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Clock className="mx-auto mb-3 h-12 w-12 text-indigo-600" />
        <h1 className="text-2xl font-bold text-slate-900">Oturum Süresi Doldu</h1>
        <p className="mt-2 text-sm text-slate-600">
          Güvenliğiniz için oturumunuz sonlandırıldı. Devam etmek için lütfen tekrar giriş yapın.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Tekrar Giriş Yap
        </Link>
      </div>
    </div>
  );
}
