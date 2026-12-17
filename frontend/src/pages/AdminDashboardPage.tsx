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
import { ConfirmModal } from '../components/ConfirmModal';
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
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const [userSearch, setUserSearch] = useState('');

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

  const tabBtnClass = (tab: AdminTab) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
      activeTab === tab
        ? 'bg-[#E8F0FE] text-[#1A73E8]'
        : 'text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124]'
    }`;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#202124]">Admin Paneli</h1>
          <p className="text-xs text-[#5F6368]">
            Kullanıcı rollerini, mekân/salon düzenlerini, kapı bilet doğrulamayı ve Outbox kuyruğunu yönetin.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[#DADCE0] bg-white p-1">
          <button type="button" onClick={() => setActiveTab('users')} className={tabBtnClass('users')}>
            <Users className="h-3.5 w-3.5" />
            Kullanıcılar
          </button>
          <button type="button" onClick={() => setActiveTab('venues')} className={tabBtnClass('venues')}>
            <Building2 className="h-3.5 w-3.5" />
            Mekân & Koltuk
          </button>
          <button type="button" onClick={() => setActiveTab('operations')} className={tabBtnClass('operations')}>
            <QrCode className="h-3.5 w-3.5" />
            Bilet & Outbox
          </button>
          <button type="button" onClick={() => setActiveTab('overview')} className={tabBtnClass('overview')}>
            <ShieldCheck className="h-3.5 w-3.5" />
            Özet
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
              : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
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
        <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#202124]">Kullanıcı & Rol Yönetimi</h2>
              <p className="text-xs text-[#5F6368]">
                Kayıtlı kullanıcıları tek tıkla Organizatör veya Admin yapabilirsiniz.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5F6368]" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Ad, soyad veya e-posta ara..."
                className="w-full rounded-md border border-[#DADCE0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DADCE0] font-medium text-[#5F6368]">
                  <th className="py-2.5 pr-3">Kullanıcı</th>
                  <th className="px-3 py-2.5">E-posta</th>
                  <th className="px-3 py-2.5">Mevcut Rol</th>
                  <th className="py-2.5 pl-3 text-right">Rol Değiştir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-2.5 pr-3 font-medium text-[#202124]">
                      {u.firstName} {u.lastName}
                    </td>
                    <td className="px-3 py-2.5 text-[#5F6368]">{u.email}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                          u.role === 'Admin'
                            ? 'bg-[#E8F0FE] text-[#1A73E8]'
                            : u.role === 'Organizer'
                              ? 'bg-[#E6F4EA] text-[#137333]'
                              : 'bg-[#F1F3F4] text-[#5F6368]'
                        }`}
                      >
                        {translateRole(u.role)}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {(['Customer', 'Organizer', 'Admin'] as UserRole[]).map((targetRole) => (
                          <button
                            key={targetRole}
                            type="button"
                            disabled={u.role === targetRole || updateRoleMutation.isPending}
                            onClick={() =>
                              updateRoleMutation.mutate({ userId: u.id, role: targetRole })
                            }
                            className={`rounded-md border px-2 py-1 text-xs font-medium transition ${
                              u.role === targetRole
                                ? 'cursor-default border-[#E8EAED] bg-[#F1F3F4] text-[#9AA0A6]'
                                : 'border-[#DADCE0] bg-white text-[#202124] hover:border-[#1A73E8] hover:bg-[#E8F0FE] hover:text-[#1A73E8]'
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 lg:col-span-4">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-[#1A73E8]" />
              <h2 className="text-sm font-semibold text-[#202124]">1. Mekânlar</h2>
            </div>

            <form onSubmit={handleCreateVenue} className="space-y-2 rounded-md border border-[#E8EAED] bg-[#F8F9FA] p-3">
              <input
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="Mekân adı (ör. Zorlu PSM)"
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
              />
              <input
                required
                value={venueCity}
                onChange={(e) => setVenueCity(e.target.value)}
                placeholder="Şehir (ör. İstanbul)"
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
              />
              <input
                required
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Açık adres"
                className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
              />
              <button
                type="submit"
                disabled={createVenueMutation.isPending}
                className="w-full rounded-md bg-[#1A73E8] py-1.5 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
              >
                {createVenueMutation.isPending ? 'Ekleniyor...' : 'Yeni Mekân Ekle'}
              </button>
            </form>

            <div className="space-y-1.5">
              {venues.map((v) => (
                <div
                  key={v.id}
                  className={`flex items-center justify-between gap-2 rounded-md border p-2.5 transition ${
                    selectedVenueId === v.id
                      ? 'border-[#1A73E8] bg-[#E8F0FE]/60'
                      : 'border-[#DADCE0] bg-white hover:bg-[#F8F9FA]'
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
                    <p className="text-xs font-semibold text-[#202124]">{v.name}</p>
                    <p className="text-[11px] text-[#5F6368]">
                      {v.city} • {v.hallCount} salon
                    </p>
                  </button>
                  <button
                    type="button"
                    title="Mekânı Sil"
                    disabled={deleteVenueMutation.isPending}
                    onClick={() =>
                      setConfirmAction({
                        title: 'Mekânı Sil',
                        description: `"${v.name}" mekânını silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
                        confirmLabel: 'Sil',
                        onConfirm: () =>
                          deleteVenueMutation.mutate(v.id, {
                            onSettled: () => setConfirmAction(null),
                          }),
                      })
                    }
                    className="rounded p-1 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 lg:col-span-4">
            <div className="flex items-center gap-1.5">
              <DoorOpen className="h-4 w-4 text-[#1A73E8]" />
              <h2 className="text-sm font-semibold text-[#202124]">2. Salonlar</h2>
            </div>

            {!selectedVenueId ? (
              <p className="rounded-md bg-[#F8F9FA] p-3 text-xs text-[#5F6368]">
                Salon eklemek veya görmek için soldan bir mekân seçin.
              </p>
            ) : (
              <>
                <form onSubmit={handleCreateHall} className="space-y-2 rounded-md border border-[#E8EAED] bg-[#F8F9FA] p-3">
                  <input
                    required
                    value={hallName}
                    onChange={(e) => setHallName(e.target.value)}
                    placeholder="Salon adı (ör. Ana Sahne)"
                    className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={hallCapacity}
                    onChange={(e) => setHallCapacity(Number(e.target.value))}
                    placeholder="Kapasite"
                    className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
                  />
                  <button
                    type="submit"
                    disabled={createHallMutation.isPending}
                    className="w-full rounded-md bg-[#1A73E8] py-1.5 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
                  >
                    {createHallMutation.isPending ? 'Ekleniyor...' : 'Seçili Mekâna Salon Ekle'}
                  </button>
                </form>

                <div className="space-y-1.5">
                  {halls.length === 0 ? (
                    <p className="text-xs text-[#5F6368]">Bu mekânda henüz salon yok.</p>
                  ) : (
                    halls.map((h) => (
                      <div
                        key={h.id}
                        className={`flex items-center justify-between gap-2 rounded-md border p-2.5 transition ${
                          selectedHallId === h.id
                            ? 'border-[#1A73E8] bg-[#E8F0FE]/60'
                            : 'border-[#DADCE0] bg-white hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedHallId(h.id)}
                          className="flex-1 text-left"
                        >
                          <p className="text-xs font-semibold text-[#202124]">{h.name}</p>
                          <p className="text-[11px] text-[#5F6368]">
                            Koltuk: {h.currentSeatCount} / {h.totalCapacity}
                          </p>
                        </button>
                        <button
                          type="button"
                          title="Salonu ve Koltuklarını Sil"
                          disabled={deleteHallMutation.isPending}
                          onClick={() =>
                            setConfirmAction({
                              title: 'Salonu Sil',
                              description: `"${h.name}" salonunu ve içindeki tüm koltukları silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
                              confirmLabel: 'Sil',
                              onConfirm: () =>
                                deleteHallMutation.mutate(h.id, {
                                  onSettled: () => setConfirmAction(null),
                                }),
                            })
                          }
                          className="rounded p-1 text-[#5F6368] hover:bg-[#FCE8E6] hover:text-[#C5221F]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 rounded-lg border border-[#DADCE0] bg-white p-4 lg:col-span-4">
            <div className="flex items-center gap-1.5">
              <Grid3X3 className="h-4 w-4 text-[#1A73E8]" />
              <h2 className="text-sm font-semibold text-[#202124]">3. Koltuk Düzeni</h2>
            </div>

            {!selectedHallId ? (
              <p className="rounded-md bg-[#F8F9FA] p-3 text-xs text-[#5F6368]">
                Toplu koltuk üretmek veya düzenlemek için ortadan bir salon seçin.
              </p>
            ) : (
              <>
                <form onSubmit={handleGenerateSeats} className="space-y-2 rounded-md border border-[#E8EAED] bg-[#F8F9FA] p-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#5F6368]">
                      Sıralar (virgülle ayırın)
                    </label>
                    <input
                      required
                      value={seatRowsInput}
                      onChange={(e) => setSeatRowsInput(e.target.value)}
                      placeholder="A,B,C,D"
                      className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5F6368]">
                        Sıra Başı Koltuk
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        required
                        value={seatsPerRow}
                        onChange={(e) => setSeatsPerRow(Number(e.target.value))}
                        className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#5F6368]">
                        Kategori
                      </label>
                      <select
                        value={seatCategory}
                        onChange={(e) => setSeatCategory(Number(e.target.value))}
                        className="w-full rounded-md border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#1A73E8]"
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
                    className="w-full rounded-md bg-[#1A73E8] py-1.5 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
                  >
                    {generateSeatsMutation.isPending ? 'Üretiliyor...' : 'Toplu Koltuk Üret'}
                  </button>
                </form>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-[#5F6368]">
                    Mevcut Koltuklar ({seats.length}) — Aktif/Pasif için tıklayın
                  </p>
                  <div className="flex max-h-60 flex-wrap gap-1 overflow-y-auto rounded-md border border-[#E8EAED] p-2">
                    {seats.length === 0 ? (
                      <p className="text-xs text-[#5F6368]">Henüz koltuk üretilmemiş.</p>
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
                          className={`rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                            s.isActive
                              ? s.category.toLowerCase().includes('vip')
                                ? 'border-[#FEEFC3] bg-[#FEF7E0] text-[#B06000]'
                                : 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
                              : 'border-[#DADCE0] bg-[#F1F3F4] text-[#9AA0A6] line-through'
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
        <div className="space-y-4">
          <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
            <div className="mb-3 flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[#1A73E8]" />
              <div>
                <h2 className="text-sm font-semibold text-[#202124]">Kapıda Bilet Doğrulama (Check-in)</h2>
                <p className="text-xs text-[#5F6368]">
                  Müşterinin bilet kodunu girerek giriş onayını ve koltuk bilgisini doğrulayın.
                </p>
              </div>
            </div>

            <form onSubmit={handleValidateTicket} className="flex flex-col gap-2 sm:flex-row">
              <input
                required
                value={ticketCode}
                onChange={(e) => setTicketCode(e.target.value)}
                placeholder="Bilet kodu (ör. TKT-2026-...)"
                className="flex-1 rounded-md border border-[#DADCE0] bg-white px-3 py-2 font-mono text-xs text-[#202124] outline-none focus:border-[#1A73E8]"
              />
              <button
                type="submit"
                disabled={validateTicketMutation.isPending}
                className="rounded-md bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
              >
                {validateTicketMutation.isPending ? 'Doğrulanıyor...' : 'Bileti Doğrula'}
              </button>
            </form>

            {validatedTicket && (
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-md border border-[#CEEAD6] bg-[#E6F4EA] p-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[11px] font-medium text-[#137333]">Etkinlik</p>
                  <p className="font-semibold text-[#202124]">{validatedTicket.eventTitle || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#137333]">Koltuk</p>
                  <p className="font-semibold text-[#202124]">{validatedTicket.seat || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#137333]">Bilet Kodu</p>
                  <p className="font-mono font-semibold text-[#202124]">{validatedTicket.ticketCode || '—'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#137333]">Durum</p>
                  <span className="inline-block rounded bg-[#137333] px-2 py-0.5 text-[11px] font-medium text-white">
                    {validatedTicket.status ? translateStatus(validatedTicket.status) : 'Onaylandı'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-[#1A73E8]" />
                <div>
                  <h2 className="text-sm font-semibold text-[#202124]">Outbox Mesaj Kuyruğu</h2>
                  <p className="text-xs text-[#5F6368]">
                    Arka plan e-posta ve domain olaylarını izleyin, gerekirse manuel işleyin.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#DADCE0] bg-white px-2.5 py-1 text-xs font-medium text-[#202124]">
                  <input
                    type="checkbox"
                    checked={onlyUnprocessed}
                    onChange={(e) => setOnlyUnprocessed(e.target.checked)}
                    className="rounded border-[#DADCE0] text-[#1A73E8]"
                  />
                  Sadece İşlenmeyenler
                </label>

                <button
                  type="button"
                  onClick={() => outboxQuery.refetch()}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DADCE0] bg-white px-2.5 py-1 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Yenile
                </button>

                <button
                  type="button"
                  disabled={processOutboxMutation.isPending}
                  onClick={() => processOutboxMutation.mutate()}
                  className="inline-flex items-center gap-1 rounded-md bg-[#1A73E8] px-3 py-1 text-xs font-medium text-white hover:bg-[#1557B0] disabled:opacity-50"
                >
                  <Play className="h-3 w-3" />
                  {processOutboxMutation.isPending ? 'İşleniyor...' : 'Şimdi İşle'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DADCE0] font-medium text-[#5F6368]">
                    <th className="py-2 pr-3">Olay Tipi</th>
                    <th className="px-3 py-2">Oluşturulma</th>
                    <th className="px-3 py-2">Durum</th>
                    <th className="px-3 py-2">Tekrar</th>
                    <th className="py-2 pl-3">Hata / Korelasyon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAED]">
                  {outboxMessages.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 text-center text-[#5F6368]">
                        Gösterilecek Outbox kaydı yok.
                      </td>
                    </tr>
                  ) : (
                    outboxMessages.map((msg) => (
                      <tr key={msg.id} className="hover:bg-[#F8F9FA]">
                        <td className="py-2.5 pr-3 font-medium text-[#202124]">{msg.type || '—'}</td>
                        <td className="px-3 py-2.5 text-[#5F6368]">
                          {new Date(msg.createdAt).toLocaleString('tr-TR', {
                            dateStyle: 'short',
                            timeStyle: 'medium',
                          })}
                        </td>
                        <td className="px-3 py-2.5">
                          {msg.processedAt ? (
                            <span className="rounded bg-[#E6F4EA] px-2 py-0.5 text-[11px] font-medium text-[#137333]">
                              İşlendi
                            </span>
                          ) : msg.errorMessage ? (
                            <span className="rounded bg-[#FCE8E6] px-2 py-0.5 text-[11px] font-medium text-[#C5221F]">
                              Hatalı
                            </span>
                          ) : (
                            <span className="rounded bg-[#FEF7E0] px-2 py-0.5 text-[11px] font-medium text-[#B06000]">
                              Bekliyor
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[#202124]">{msg.retryCount}</td>
                        <td className="max-w-xs truncate py-2.5 pl-3 font-mono text-[11px] text-[#5F6368]">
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
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
              <p className="text-xs font-medium text-[#5F6368]">Toplam Kullanıcı</p>
              <p className="mt-1 text-xl font-semibold text-[#202124]">{dash.totalUsers}</p>
              <p className="mt-0.5 text-[11px] text-[#1A73E8]">{dash.totalOrganizers} organizatör</p>
            </div>
            <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
              <p className="text-xs font-medium text-[#5F6368]">Etkinlik / Aktif Seans</p>
              <p className="mt-1 text-xl font-semibold text-[#202124]">
                {dash.totalEvents} / {dash.activePublishedSessions}
              </p>
              <p className="mt-0.5 text-[11px] text-[#5F6368]">{dash.cancelledEvents} iptal</p>
            </div>
            <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
              <p className="text-xs font-medium text-[#5F6368]">Toplam İşlem Hacmi</p>
              <p className="mt-1 text-xl font-semibold text-[#1A73E8]">
                {formatMoney(dash.totalTransactionVolume)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#5F6368]">
                Başarısız ödeme %{dash.failedPaymentRate.toFixed(1)}
              </p>
            </div>
            <div className="rounded-lg border border-[#DADCE0] bg-white px-4 py-3">
              <p className="text-xs font-medium text-[#5F6368]">Outbox Hata Sayısı</p>
              <p className="mt-1 text-xl font-semibold text-[#202124]">{dash.failedOutboxCount}</p>
              <p className="mt-0.5 text-[11px] text-[#5F6368]">Arka plan mesaj kuyruğu</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
              <h3 className="mb-2.5 text-sm font-semibold text-[#202124]">Öne Çıkan Şehirler</h3>
              <div className="divide-y divide-[#E8EAED]">
                {dash.topCities.map((c) => (
                  <div key={c.name} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="text-[#5F6368]">{c.name}</span>
                    <span className="font-semibold text-[#202124]">{c.count}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-[#DADCE0] bg-white p-4">
              <h3 className="mb-2.5 text-sm font-semibold text-[#202124]">Öne Çıkan Kategoriler</h3>
              <div className="divide-y divide-[#E8EAED]">
                {dash.topCategories.map((c) => (
                  <div key={c.name} className="flex items-center justify-between py-1.5 text-xs">
                    <span className="text-[#5F6368]">{c.name}</span>
                    <span className="font-semibold text-[#202124]">{c.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title ?? ''}
        description={confirmAction?.description ?? ''}
        confirmLabel={confirmAction?.confirmLabel ?? 'Onayla'}
        variant="danger"
        loading={deleteVenueMutation.isPending || deleteHallMutation.isPending}
        onConfirm={() => confirmAction?.onConfirm()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
