import { Link } from 'react-router-dom';
import { Clock, ShieldAlert } from 'lucide-react';

export function UnauthorizedPage() {
  return (
    <div className="mx-auto max-w-sm py-10 text-center">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-6">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#FEF7E0] text-[#B06000]">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[#202124]">Yetkisiz Erişim</h1>
        <p className="mt-1.5 text-xs text-[#5F6368]">
          Bu sayfayı görüntülemek için gerekli rol yetkisine sahip değilsiniz.
        </p>
        <Link
          to="/"
          className="mt-5 inline-block rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0]"
        >
          Ana Sayfaya Dön
        </Link>
      </div>
    </div>
  );
}

export function SessionExpiredPage() {
  return (
    <div className="mx-auto max-w-sm py-10 text-center">
      <div className="rounded-lg border border-[#DADCE0] bg-white p-6">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
          <Clock className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-[#202124]">Oturum Süresi Doldu</h1>
        <p className="mt-1.5 text-xs text-[#5F6368]">
          Güvenliğiniz için oturumunuz sonlandırıldı. Devam etmek için lütfen tekrar giriş yapın.
        </p>
        <Link
          to="/login"
          className="mt-5 inline-block rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0]"
        >
          Tekrar Giriş Yap
        </Link>
      </div>
    </div>
  );
}
