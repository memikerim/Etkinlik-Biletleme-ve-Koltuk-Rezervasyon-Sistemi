import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Ticket,
  X,
} from 'lucide-react';
import { authApi, notificationsApi } from '../api/endpoints';
import { useAuthStore } from '../store/authStore';

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { accessToken, refreshToken, email, role, clearAuth } = useAuthStore();

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.unreadCount,
    enabled: Boolean(accessToken),
    refetchInterval: 30000,
  });

  const handleLogout = async () => {
    try {
      if (accessToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // Yerel oturumu her durumda temizle
    } finally {
      clearAuth();
      navigate('/login');
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold text-indigo-600">
            <Ticket className="h-6 w-6" />
            <span>BiletlemeSistemi</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Ana menü">
            <NavLink to="/" end className={navLinkClass}>
              <Calendar className="h-4 w-4" />
              Etkinlikler
            </NavLink>

            {accessToken && (
              <>
                <NavLink to="/my-tickets" className={navLinkClass}>
                  <Ticket className="h-4 w-4" />
                  Biletlerim
                </NavLink>
                <NavLink to="/my-reservations" className={navLinkClass}>
                  Rezervasyonlarım
                </NavLink>
                <NavLink to="/favorites" className={navLinkClass}>
                  <Heart className="h-4 w-4" />
                  Favoriler
                </NavLink>
                {(role === 'Organizer' || role === 'Admin') && (
                  <NavLink to="/organizer" className={navLinkClass}>
                    <LayoutDashboard className="h-4 w-4" />
                    Organizatör
                  </NavLink>
                )}
                {role === 'Admin' && (
                  <NavLink to="/admin" className={navLinkClass}>
                    <Shield className="h-4 w-4" />
                    Admin
                  </NavLink>
                )}
              </>
            )}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {accessToken ? (
              <>
                <Link
                  to="/notifications"
                  aria-label="Bildirimler"
                  className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Bell className="h-5 w-5" />
                  {(unreadData?.unreadCount ?? 0) > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
                      {unreadData?.unreadCount}
                    </span>
                  )}
                </Link>
                <div className="text-right text-xs">
                  <p className="font-semibold text-slate-800">{email}</p>
                  <p className="text-slate-500">{role}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" />
                  Çıkış
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Giriş Yap
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Kayıt Ol
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Menüyü aç/kapat"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Etkinlikler
              </NavLink>
              {accessToken ? (
                <>
                  <NavLink
                    to="/my-tickets"
                    className={navLinkClass}
                    onClick={() => setMobileOpen(false)}
                  >
                    Biletlerim
                  </NavLink>
                  <NavLink
                    to="/my-reservations"
                    className={navLinkClass}
                    onClick={() => setMobileOpen(false)}
                  >
                    Rezervasyonlarım
                  </NavLink>
                  <NavLink
                    to="/favorites"
                    className={navLinkClass}
                    onClick={() => setMobileOpen(false)}
                  >
                    Favoriler
                  </NavLink>
                  <NavLink
                    to="/notifications"
                    className={navLinkClass}
                    onClick={() => setMobileOpen(false)}
                  >
                    Bildirimler ({unreadData?.unreadCount ?? 0})
                  </NavLink>
                  {(role === 'Organizer' || role === 'Admin') && (
                    <NavLink
                      to="/organizer"
                      className={navLinkClass}
                      onClick={() => setMobileOpen(false)}
                    >
                      Organizatör Paneli
                    </NavLink>
                  )}
                  {role === 'Admin' && (
                    <NavLink
                      to="/admin"
                      className={navLinkClass}
                      onClick={() => setMobileOpen(false)}
                    >
                      Admin Paneli
                    </NavLink>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-left text-sm font-medium text-red-600"
                  >
                    Çıkış Yap ({email})
                  </button>
                </>
              ) : (
                <div className="mt-2 flex gap-2">
                  <Link
                    to="/login"
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium"
                    onClick={() => setMobileOpen(false)}
                  >
                    Giriş Yap
                  </Link>
                  <Link
                    to="/register"
                    className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-center text-sm font-medium text-white"
                    onClick={() => setMobileOpen(false)}
                  >
                    Kayıt Ol
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        Etkinlik, Biletleme ve Koltuk Rezervasyon Sistemi &copy; {new Date().getFullYear()}
      </footer>
    </div>
  );
}
