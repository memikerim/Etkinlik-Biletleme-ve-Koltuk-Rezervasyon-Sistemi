import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  ChevronDown,
  Heart,
  LayoutDashboard,
  KeyRound,
  LogOut,
  Shield,
  Ticket,
  User,
} from 'lucide-react';
import { authApi, notificationsApi } from '../api/endpoints';
import { useAuthStore } from '../store/authStore';
import { translateRole } from '../utils/labels';

export function Layout() {
  const navigate = useNavigate();
  const { accessToken, refreshToken, email, role, clearAuth } = useAuthStore();
  const isAuthenticated = Boolean(accessToken);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const unreadQuery = useQuery({
    queryKey: ['unread-notifications'],
    queryFn: notificationsApi.unreadCount,
    enabled: isAuthenticated,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    try {
      await authApi.logout(refreshToken);
    } catch {
      // Yerel oturum her durumda temizlenir
    } finally {
      clearAuth();
      navigate('/login');
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative px-1 py-1 text-sm font-medium transition-colors ${
      isActive
        ? 'text-indigo-600 after:absolute after:-bottom-1 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-indigo-600'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f7f4] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-indigo-600">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Ticket className="h-5 w-5" />
            </span>
            <span>BiletlemeSistemi</span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Etkinlikler
            </NavLink>
            {isAuthenticated && (
              <>
                <NavLink to="/my-tickets" className={navLinkClass}>
                  Biletlerim
                </NavLink>
                <NavLink to="/my-reservations" className={navLinkClass}>
                  Rezervasyonlarım
                </NavLink>
                <NavLink to="/favorites" className={navLinkClass}>
                  Favoriler
                </NavLink>
              </>
            )}
          </nav>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <>
                <Link
                  to="/notifications"
                  aria-label="Bildirimler"
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-indigo-600"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>

                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-left transition hover:bg-slate-50"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                      {(email?.[0] ?? 'K').toUpperCase()}
                    </span>
                    <div className="hidden sm:block">
                      <p className="max-w-[150px] truncate text-xs font-semibold text-slate-800">
                        {email}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">{translateRole(role)}</p>
                    </div>
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl">
                      <div className="border-b border-slate-100 px-4 py-2.5 sm:hidden">
                        <p className="truncate text-xs font-semibold text-slate-800">{email}</p>
                        <p className="text-[11px] text-slate-500">{translateRole(role)}</p>
                      </div>

                      <Link
                        to="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <KeyRound className="h-4 w-4 text-indigo-600" />
                        Profilim & Şifre
                      </Link>

                      {(role === 'Organizer' || role === 'Admin') && (
                        <Link
                          to="/organizer"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          <LayoutDashboard className="h-4 w-4 text-indigo-600" />
                          Organizatör Paneli
                        </Link>
                      )}

                      {role === 'Admin' && (
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          <Shield className="h-4 w-4 text-indigo-600" />
                          Admin Paneli
                        </Link>
                      )}

                      <div className="my-1 border-t border-slate-100 md:hidden" />

                      <Link
                        to="/my-tickets"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 md:hidden"
                      >
                        <Ticket className="h-4 w-4" />
                        Biletlerim
                      </Link>
                      <Link
                        to="/my-reservations"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 md:hidden"
                      >
                        <Calendar className="h-4 w-4" />
                        Rezervasyonlarım
                      </Link>
                      <Link
                        to="/favorites"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 md:hidden"
                      >
                        <Heart className="h-4 w-4" />
                        Favoriler
                      </Link>

                      <div className="my-1 border-t border-slate-100" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Çıkış Yap
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <User className="h-4 w-4" />
                  Giriş Yap
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                >
                  Kayıt Ol
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200/80 bg-white py-5 text-center text-xs text-slate-500">
        Etkinlik, Biletleme ve Koltuk Rezervasyon Sistemi © 2026 • Tüm hakları saklıdır.
      </footer>
    </div>
  );
}