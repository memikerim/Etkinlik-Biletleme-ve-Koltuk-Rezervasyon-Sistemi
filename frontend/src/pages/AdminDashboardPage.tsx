import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  DoorOpen,
  Grid3X3,
  Inbox,
  Play,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { adminUsersApi, hallsApi, outboxApi, reportsApi, ticketsApi, venuesApi } from '../api/endpoints';
import { extractProblemMessage } from '../api/client';
import { ErrorState, PageSkeleton } from '../components/States';
import { translateRole, translateSeatCategory, translateStatus } from '../utils/labels';
import type { UserRole, ValidateTicketResponse } from '../types/api';

type AdminTab = 'users' | 'venues' | 'operations' | 'overview';

function formatMoney(v: number) {
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(v);
}

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Kullanıcı arama
  const [userSearch, setUserSearch] = useState('');

  // Mekân -> Salon -> Koltuk
  const [venueName, setVenueName] = useState('');
  const [venueCity, setVenueCity] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  const [selectedVenueId, setSelectedVenueId] = useState<string>('');

  const [hallName, setHallName] = useState('');
  const [hallCapacity, setHallCapacity] = useState(60);
  const [selectedHallId, setSelectedHallId] = useState<string>('');

  const [seatRowsInput, setSeatRowsInput] = useState('A,B,C,D');
  const [seatsPerRow, setSeatsPerRow] = useState(10);
  const [seatCategory, setSeatCategory] = useState<number>(1);

  // Bilet Doğrulama & Outbox
  const [ticketCode, setTicketCode] = useState('');
  const [validatedTicket, setValidatedTicket] = useState<ValidateTicketResponse | null>(null);
  const [onlyUnprocessed, setOnlyUnprocessed] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: reportsApi.adminDashboard,
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch],
    queryFn: () => adminUsersApi.list(userSearch.trim() || undefined),
  });

  const venuesQuery = useQuery({
    queryKey: ['venues-list'],
    queryFn: venuesApi.list,
  });

  const venueDetailQuery = useQuery({
    queryKey: ['venue-detail', selectedVenueId],
    queryFn: () => venuesApi.getById(selectedVenueId),
    enabled: Boolean(selectedVenueId),
  });

  const hallSeatsQuery = useQuery({
    queryKey: ['hall-seats', selectedHallId],
    queryFn: () => hallsApi.getSeats(selectedHallId),
    enabled: Boolean(selectedHallId),
  });

  const outboxQuery = useQuery({
    queryKey: ['admin-outbox', onlyUnprocessed],
    queryFn: () => outboxApi.list(onlyUnprocessed, 50),
    enabled: activeTab === 'operations',
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UserRole }) =>
      adminUsersApi.updateRole(userId, role),
    onSuccess: (updated) => {
      setFeedback({
        type: 'ok',
        text: `${updated.email} kullanıcısının rolü "${translateRole(updated.role)}" olarak güncellendi. (Değişikliğin etkili olması için kullanıcının yeniden giriş yapması gerekir.)`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const createVenueMutation = useMutation({
    mutationFn: () =>
      venuesApi.create({
        name: venueName.trim(),
        city: venueCity.trim(),
        address: venueAddress.trim(),
      }),
    onSuccess: (v) => {
      setFeedback({ type: 'ok', text: `"${v.name}" mekânı eklendi. Şimdi orta sütundan salon ekleyebilirsiniz.` });
      setVenueName('');
      setVenueCity('');
      setVenueAddress('');
      setSelectedVenueId(v.id);
      setSelectedHallId('');
      queryClient.invalidateQueries({ queryKey: ['venues-list'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const deleteVenueMutation = useMutation({
    mutationFn: (id: string) => venuesApi.remove(id),
    onSuccess: (_data, deletedId) => {
      setFeedback({ type: 'ok', text: 'Mekân silindi.' });
      if (selectedVenueId === deletedId) {
        setSelectedVenueId('');
        setSelectedHallId('');
      }
      queryClient.invalidateQueries({ queryKey: ['venues-list'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const createHallMutation = useMutation({
    mutationFn: () =>
      venuesApi.createHall(selectedVenueId, {
        name: hallName.trim(),
        totalCapacity: Number(hallCapacity),
      }),
    onSuccess: (h) => {
      setFeedback({ type: 'ok', text: `"${h.name}" salonu eklendi. Şimdi sağ sütundan koltuk düzeni üretebilirsiniz.` });
      setHallName('');
      setSelectedHallId(h.id);
      queryClient.invalidateQueries({ queryKey: ['venue-detail', selectedVenueId] });
      queryClient.invalidateQueries({ queryKey: ['venues-list'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const deleteHallMutation = useMutation({
    mutationFn: (id: string) => hallsApi.remove(id),
    onSuccess: (_data, deletedId) => {
      setFeedback({ type: 'ok', text: 'Salon ve koltukları silindi. Yeniden salon ekleyebilirsiniz.' });
      if (selectedHallId === deletedId) {
        setSelectedHallId('');
      }
      queryClient.invalidateQueries({ queryKey: ['venue-detail', selectedVenueId] });
      queryClient.invalidateQueries({ queryKey: ['venues-list'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const generateSeatsMutation = useMutation({
    mutationFn: () => {
      const rows = seatRowsInput
        .split(',')
        .map((r) => r.trim().toUpperCase())
        .filter(Boolean);
      return hallsApi.generateSeats(selectedHallId, {
        rows,
        seatsPerRow: Number(seatsPerRow),
        category: Number(seatCategory),
      });
    },
    onSuccess: () => {
      setFeedback({ type: 'ok', text: 'Salon koltukları başarıyla üretildi.' });
      queryClient.invalidateQueries({ queryKey: ['hall-seats', selectedHallId] });
      queryClient.invalidateQueries({ queryKey: ['venue-detail', selectedVenueId] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const toggleSeatStatusMutation = useMutation({
    mutationFn: ({ seatId, isActive }: { seatId: string; isActive: boolean }) =>
      hallsApi.updateSeatStatus(selectedHallId, seatId, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hall-seats', selectedHallId] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const validateTicketMutation = useMutation({
    mutationFn: () => ticketsApi.validate(ticketCode.trim()),
    onSuccess: (res) => {
      setValidatedTicket(res);
      setFeedback({ type: 'ok', text: res.message || 'Bilet doğrulandı.' });
      setTicketCode('');
    },
    onError: (err) => {
      setValidatedTicket(null);
      setFeedback({ type: 'err', text: extractProblemMessage(err) });
    },
  });

  const processOutboxMutation = useMutation({
    mutationFn: outboxApi.processNow,
    onSuccess: (res) => {
      setFeedback({
        type: 'ok',
        text: `Outbox işlendi. İşlenen mesaj sayısı: ${res.processedCount}`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-outbox'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => setFeedback({ type: 'err', text: extractProblemMessage(err) }),
  });

  const handleCreateVenue = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    createVenueMutation.mutate();
  };

  const handleCreateHall = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selectedVenueId) return;
    createHallMutation.mutate();
  };

  const handleGenerateSeats = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selectedHallId) return;
    generateSeatsMutation.mutate();
  };

  const handleValidateTicket = (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!ticketCode.trim()) return;
    validateTicketMutation.mutate();
  };

  if (dashboardQuery.isLoading) return <PageSkeleton />;
  if (dashboardQuery.isError) {
    return (
      <ErrorState
        message={extractProblemMessage(dashboardQuery.error)}
        onRetry={() => dashboardQuery.refetch()}
      />
    );
  }

  const dash = dashboardQuery.data;
  const users = usersQuery.data ?? [];
  const venues = venuesQuery.data ?? [];
  const halls = venueDetailQuery.data?.halls ?? [];
  const seats = hallSeatsQuery.data ?? [];
  const outboxMessages = outboxQuery.data ?? [];

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Admin Paneli</h1>
          <p className="text-sm text-slate-500">
            Kullanıcı rollerini, mekân/salon düzenlerini, kapı bilet doğrulamayı ve Outbox kuyruğunu yönetin.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'users'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Kullanıcılar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('venues')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'venues'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Mekân & Koltuk
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('operations')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'operations'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" />
            Bilet & Outbox
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'overview'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Özet
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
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

      {/* TAB 1: KULLANICI & ROL YÖNETİMİ */}
      {activeTab === 'users' && (
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Kullanıcı & Rol Yönetimi</h2>
              <p className="text-xs text-slate-500">
                Kayıtlı kullanıcıları tek tıkla Organizatör veya Admin yapabilirsiniz.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Ad, soyad veya e-posta ara..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                  <th className="py-3 pr-4">Kullanıcı</th>
                  <th className="px-3 py-3">E-posta</th>
                  <th className="px-3 py-3">Mevcut Rol</th>
                  <th className="py-3 pl-3 text-right">Rol Değiştir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4 font-semibold text-slate-900">
                      {u.firstName} {u.lastName}
                    </td>
                    <td className="px-3 py-3.5 text-slate-600">{u.email}</td>
                    <td className="px-3 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.role === 'Admin'
                            ? 'bg-indigo-100 text-indigo-800'
                            : u.role === 'Organizer'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {translateRole(u.role)}
                      </span>
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(['Customer', 'Organizer', 'Admin'] as UserRole[]).map((targetRole) => (
                          <button
                            key={targetRole}
                            type="button"
                            disabled={u.role === targetRole || updateRoleMutation.isPending}
                            onClick={() =>
                              updateRoleMutation.mutate({ userId: u.id, role: targetRole })
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                              u.role === targetRole
                                ? 'cursor-default bg-slate-100 text-slate-400'
                                : targetRole === 'Organizer'
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                                  : targetRole === 'Admin'
                                    ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white'
                                    : 'bg-slate-50 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {translateRole(targetRole)}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MEKÂN, SALON & KOLTUK */}
      {activeTab === 'venues' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-4">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">1. Mekânlar</h2>
            </div>

            <form onSubmit={handleCreateVenue} className="space-y-2.5 rounded-2xl bg-slate-50 p-3.5">
              <input
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="Mekân adı (ör. Zorlu PSM)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
              />
              <input
                required
                value={venueCity}
                onChange={(e) => setVenueCity(e.target.value)}
                placeholder="Şehir (ör. İstanbul)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
              />
              <input
                required
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Açık adres"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
              />
              <button
                type="submit"
                disabled={createVenueMutation.isPending}
                className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {createVenueMutation.isPending ? 'Ekleniyor...' : 'Yeni Mekân Ekle'}
              </button>
            </form>

            <div className="space-y-2">
              {venues.map((v) => (
                <div
                  key={v.id}
                  className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 transition ${
                    selectedVenueId === v.id
                      ? 'border-indigo-400 bg-indigo-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVenueId(v.id);
                      setSelectedHallId('');
                    }}
                    className="flex-1 text-left"
                  >
                    <p className="text-sm font-bold text-slate-900">{v.name}</p>
                    <p className="text-xs text-slate-500">
                      {v.city} • {v.hallCount} salon
                    </p>
                  </button>
                  <button
                    type="button"
                    title="Mekânı Sil"
                    disabled={deleteVenueMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`"${v.name}" mekânını silmek istediğinize emin misiniz?`)) {
                        deleteVenueMutation.mutate(v.id);
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-4">
            <div className="flex items-center gap-2">
              <DoorOpen className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">2. Salonlar</h2>
            </div>

            {!selectedVenueId ? (
              <p className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-500">
                Salon eklemek veya görmek için soldan bir mekân seçin.
              </p>
            ) : (
              <>
                <form onSubmit={handleCreateHall} className="space-y-2.5 rounded-2xl bg-slate-50 p-3.5">
                  <input
                    required
                    value={hallName}
                    onChange={(e) => setHallName(e.target.value)}
                    placeholder="Salon adı (ör. Ana Sahne)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={hallCapacity}
                    onChange={(e) => setHallCapacity(Number(e.target.value))}
                    placeholder="Kapasite"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
                  />
                  <button
                    type="submit"
                    disabled={createHallMutation.isPending}
                    className="w-full rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {createHallMutation.isPending ? 'Ekleniyor...' : 'Seçili Mekâna Salon Ekle'}
                  </button>
                </form>

                <div className="space-y-2">
                  {halls.length === 0 ? (
                    <p className="text-xs text-slate-500">Bu mekânda henüz salon yok.</p>
                  ) : (
                    halls.map((h) => (
                      <div
                        key={h.id}
                        className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 transition ${
                          selectedHallId === h.id
                            ? 'border-indigo-400 bg-indigo-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedHallId(h.id)}
                          className="flex-1 text-left"
                        >
                          <p className="text-sm font-bold text-slate-900">{h.name}</p>
                          <p className="text-xs text-slate-500">
                            Koltuk: {h.currentSeatCount} / {h.totalCapacity}
                          </p>
                        </button>
                        <button
                          type="button"
                          title="Salonu ve Koltuklarını Sil"
                          disabled={deleteHallMutation.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `"${h.name}" salonunu ve içindeki koltukları silmek istediğinize emin misiniz?`,
                              )
                            ) {
                              deleteHallMutation.mutate(h.id);
                            }
                          }}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-4">
            <div className="flex items-center gap-2">
              <Grid3X3 className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">3. Koltuk Düzeni</h2>
            </div>

            {!selectedHallId ? (
              <p className="rounded-2xl bg-slate-50 p-4 text-xs text-slate-500">
                Toplu koltuk üretmek veya düzenlemek için ortadan bir salon seçin.
              </p>
            ) : (
              <>
                <form onSubmit={handleGenerateSeats} className="space-y-2.5 rounded-2xl bg-slate-50 p-3.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Sıralar (virgülle ayırın)
                    </label>
                    <input
                      required
                      value={seatRowsInput}
                      onChange={(e) => setSeatRowsInput(e.target.value)}
                      placeholder="A,B,C,D"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Sıra Başı Koltuk
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        required
                        value={seatsPerRow}
                        onChange={(e) => setSeatsPerRow(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Kategori
                      </label>
                      <select
                        value={seatCategory}
                        onChange={(e) => setSeatCategory(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-400"
                      >
                        <option value={1}>Standart</option>
                        <option value={2}>VIP</option>
                        <option value={3}>Balkon</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={generateSeatsMutation.isPending}
                    className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {generateSeatsMutation.isPending ? 'Üretiliyor...' : 'Toplu Koltuk Üret'}
                  </button>
                </form>

                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-600">
                    Mevcut Koltuklar ({seats.length}) — Aktif/Pasif için tıklayın
                  </p>
                  <div className="flex max-h-64 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-slate-100 p-2.5">
                    {seats.length === 0 ? (
                      <p className="text-xs text-slate-400">Henüz koltuk üretilmemiş.</p>
                    ) : (
                      seats.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            toggleSeatStatusMutation.mutate({
                              seatId: s.id,
                              isActive: !s.isActive,
                            })
                          }
                          title={`${s.rowNumber}${s.seatNumber} (${translateSeatCategory(s.category)}) - ${s.isActive ? 'Aktif' : 'Pasif'}`}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                            s.isActive
                              ? s.category.toLowerCase().includes('vip')
                                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-100 text-slate-400 line-through hover:bg-slate-200'
                          }`}
                        >
                          {s.rowNumber}
                          {s.seatNumber}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BİLET DOĞRULAMA (CHECK-IN) & OUTBOX KUYRUĞU */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <div className="mb-4 flex items-center gap-2">
              <QrCode className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">Kapıda Bilet Doğrulama (Check-in)</h2>
                <p className="text-xs text-slate-500">
                  Müşterinin bilet kodunu girerek giriş onayını ve koltuk bilgisini doğrulayın.
                </p>
              </div>
            </div>

            <form onSubmit={handleValidateTicket} className="flex flex-col gap-3 sm:flex-row">
              <input
                required
                value={ticketCode}
                onChange={(e) => setTicketCode(e.target.value)}
                placeholder="Bilet kodu (ör. TKT-2026-...)"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-sm outline-none focus:border-indigo-400 focus:bg-white"
              />
              <button
                type="submit"
                disabled={validateTicketMutation.isPending}
                className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {validateTicketMutation.isPending ? 'Doğrulanıyor...' : 'Bileti Doğrula'}
              </button>
            </form>

            {validatedTicket && (
              <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-emerald-700">Etkinlik</p>
                  <p className="font-bold text-slate-900">{validatedTicket.eventTitle || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-emerald-700">Koltuk</p>
                  <p className="font-bold text-slate-900">{validatedTicket.seat || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-emerald-700">Bilet Kodu</p>
                  <p className="font-mono font-bold text-slate-900">{validatedTicket.ticketCode || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-emerald-700">Durum</p>
                  <span className="inline-block rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">
                    {validatedTicket.status ? translateStatus(validatedTicket.status) : 'Onaylandı'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="h-5 w-5 text-indigo-600" />
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Outbox Mesaj Kuyruğu</h2>
                  <p className="text-xs text-slate-500">
                    Arka plan e-posta ve domain olaylarını izleyin, gerekirse manuel işleyin.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyUnprocessed}
                    onChange={(e) => setOnlyUnprocessed(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Sadece İşlenmeyenler
                </label>

                <button
                  type="button"
                  onClick={() => outboxQuery.refetch()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Yenile
                </button>

                <button
                  type="button"
                  disabled={processOutboxMutation.isPending}
                  onClick={() => processOutboxMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {processOutboxMutation.isPending ? 'İşleniyor...' : 'Şimdi İşle'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 font-semibold uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Olay Tipi</th>
                    <th className="px-3 py-2.5">Oluşturulma</th>
                    <th className="px-3 py-2.5">Durum</th>
                    <th className="px-3 py-2.5">Tekrar</th>
                    <th className="py-2.5 pl-3">Hata / Korelasyon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {outboxMessages.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Gösterilecek Outbox kaydı yok.
                      </td>
                    </tr>
                  ) : (
                    outboxMessages.map((msg) => (
                      <tr key={msg.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-semibold text-slate-800">{msg.type || '—'}</td>
                        <td className="px-3 py-3 text-slate-600">
                          {new Date(msg.createdAt).toLocaleString('tr-TR', {
                            dateStyle: 'short',
                            timeStyle: 'medium',
                          })}
                        </td>
                        <td className="px-3 py-3">
                          {msg.processedAt ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                              İşlendi
                            </span>
                          ) : msg.errorMessage ? (
                            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-800">
                              Hatalı
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                              Bekliyor
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-700">{msg.retryCount}</td>
                        <td className="max-w-xs truncate py-3 pl-3 font-mono text-[11px] text-slate-500">
                          {msg.errorMessage || msg.correlationId || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PLATFORM ÖZETİ */}
      {activeTab === 'overview' && dash && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Toplam Kullanıcı</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">{dash.totalUsers}</p>
              <p className="mt-1 text-xs text-indigo-600">{dash.totalOrganizers} organizatör</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Etkinlik / Aktif Seans</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                {dash.totalEvents} / {dash.activePublishedSessions}
              </p>
              <p className="mt-1 text-xs text-slate-500">{dash.cancelledEvents} iptal</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Toplam İşlem Hacmi</p>
              <p className="mt-2 text-2xl font-extrabold text-indigo-600">
                {formatMoney(dash.totalTransactionVolume)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Başarısız ödeme %{dash.failedPaymentRate.toFixed(1)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
              <p className="text-xs font-semibold uppercase text-slate-500">Outbox Hata Sayısı</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">{dash.failedOutboxCount}</p>
              <p className="mt-1 text-xs text-slate-500">Arka plan mesaj kuyruğu</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Öne Çıkan Şehirler</h3>
              <div className="space-y-2">
                {dash.topCities.map((c) => (
                  <div key={c.name} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">{c.name}</span>
                    <span className="font-bold text-slate-900">{c.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-slate-900">Öne Çıkan Kategoriler</h3>
              <div className="space-y-2">
                {dash.topCategories.map((c) => (
                  <div key={c.name} className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">{c.name}</span>
                    <span className="font-bold text-slate-900">{c.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}