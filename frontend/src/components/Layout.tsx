import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  ChevronDown,
  Heart,
  KeyRound,
  LayoutDashboard,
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
  const { accessToken, refreshToken, email, firstName, lastName, user, role, setUser, clearAuth } = useAuthStore();
  const isAuthenticated = Boolean(accessToken);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const hasName = Boolean((firstName || user?.firstName || '').trim() || (lastName || user?.lastName || '').trim());

  const profileQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: authApi.me,
    enabled: isAuthenticated && !hasName,
    retry: false,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (profileQuery.data) {
      setUser(profileQuery.data);
    }
  }, [profileQuery.data, setUser]);

  const unreadQuery = useQuery({
    queryKey: ['unread-notifications'],
    queryFn: notificationsApi.unreadCount,
    enabled: isAuthenticated,
    refetchInterval: 15_000,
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
    `relative inline-flex h-14 items-center px-3 text-sm font-medium transition-colors ${
      isActive
        ? 'text-[#1A73E8] after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-[#1A73E8]'
        : 'text-[#5F6368] hover:text-[#202124]'
    }`;

  const unreadCount = unreadQuery.data?.unreadCount ?? 0;
  const fullName = [firstName || user?.firstName, lastName || user?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  const displayName = fullName || email || 'Kullanıcı';
  const avatarInitial = (displayName[0] ?? 'K').toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F9FA] text-[#202124]">
      <header className="sticky top-0 z-40 border-b border-[#DADCE0] bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 text-base font-semibold text-[#202124]">
              <Ticket className="h-5 w-5 text-[#1A73E8]" />
              <span>Biletliyoz</span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Ana menü">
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
                  {(role === 'Organizer' || role === 'Admin') && (
                    <NavLink to="/organizer" className={navLinkClass}>
                      Organizatör
                    </NavLink>
                  )}
                  {role === 'Admin' && (
                    <NavLink to="/admin" className={navLinkClass}>
                      Admin
                    </NavLink>
                  )}
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <Link
                  to="/notifications"
                  aria-label="Bildirimler"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#5F6368] transition hover:bg-[#F1F3F4] hover:text-[#202124]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C5221F] px-1 text-[10px] font-medium text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>

                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    className="flex items-center gap-2 rounded-full border border-[#DADCE0] bg-white py-1 pl-1.5 pr-2.5 text-left transition hover:bg-[#F8F9FA]"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F0FE] text-xs font-semibold text-[#1A73E8]">
                      {avatarInitial}
                    </span>
                    <span className="hidden max-w-[160px] truncate text-xs font-medium text-[#202124] sm:inline">
                      {displayName}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#5F6368]" />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 mt-1.5 w-56 overflow-hidden rounded-lg border border-[#DADCE0] bg-white py-1 shadow-sm">
                      <div className="border-b border-[#E8EAED] px-3.5 py-2">
                        <p className="truncate text-xs font-medium text-[#202124]">{displayName}</p>
                        {fullName && email && <p className="truncate text-[11px] text-[#5F6368]">{email}</p>}
                        <p className="text-[11px] text-[#5F6368]">{translateRole(role)}</p>
                      </div>

                      <Link
                        to="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#202124] hover:bg-[#F8F9FA]"
                      >
                        <KeyRound className="h-4 w-4 text-[#5F6368]" />
                        Profilim & Şifre
                      </Link>

                      {(role === 'Organizer' || role === 'Admin') && (
                        <Link
                          to="/organizer"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#202124] hover:bg-[#F8F9FA]"
                        >
                          <LayoutDashboard className="h-4 w-4 text-[#5F6368]" />
                          Organizatör Paneli
                        </Link>
                      )}

                      {role === 'Admin' && (
                        <Link
                          to="/admin"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#202124] hover:bg-[#F8F9FA]"
                        >
                          <Shield className="h-4 w-4 text-[#5F6368]" />
                          Admin Paneli
                        </Link>
                      )}

                      <div className="my-1 border-t border-[#E8EAED] md:hidden" />

                      <Link
                        to="/my-tickets"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#5F6368] hover:bg-[#F8F9FA] md:hidden"
                      >
                        <Ticket className="h-4 w-4" />
                        Biletlerim
                      </Link>
                      <Link
                        to="/my-reservations"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#5F6368] hover:bg-[#F8F9FA] md:hidden"
                      >
                        <Calendar className="h-4 w-4" />
                        Rezervasyonlarım
                      </Link>
                      <Link
                        to="/favorites"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#5F6368] hover:bg-[#F8F9FA] md:hidden"
                      >
                        <Heart className="h-4 w-4" />
                        Favoriler
                      </Link>

                      <div className="my-1 border-t border-[#E8EAED]" />

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-[#C5221F] hover:bg-[#FCE8E6]"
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
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-[#1A73E8] transition hover:bg-[#E8F0FE]"
                >
                  <User className="h-4 w-4" />
                  Giriş Yap
                </Link>
                <Link
                  to="/register"
                  className="rounded-md bg-[#1A73E8] px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-[#1557B0]"
                >
                  Kayıt Ol
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-[#DADCE0] bg-white py-3.5 text-center text-xs text-[#5F6368]">
        Biletliyoz © 2026 • Etkinlik ve Koltuk Rezervasyon Sistemi
      </footer>
    </div>
  );
}
