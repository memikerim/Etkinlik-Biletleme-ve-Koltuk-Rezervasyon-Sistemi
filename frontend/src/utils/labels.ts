const ROLE_LABELS: Record<string, string> = {
  Customer: 'Müşteri',
  Organizer: 'Organizatör',
  Admin: 'Yönetici',
};

const STATUS_LABELS: Record<string, string> = {
  // Etkinlik
  Draft: 'Taslak',
  Published: 'Yayında',
  Completed: 'Tamamlandı',
  // Rezervasyon
  Pending: 'Beklemede',
  Confirmed: 'Onaylandı',
  Expired: 'Süresi Doldu',
  // Bilet
  Active: 'Aktif',
  Used: 'Kullanıldı',
  Validated: 'Doğrulandı',
  // Ödeme & Ortak
  Cancelled: 'İptal Edildi',
  Canceled: 'İptal Edildi',
  Refunded: 'İade Edildi',
  Failed: 'Başarısız',
  Paid: 'Ödendi',
  Queued: 'Sırada',
  Processing: 'İşleniyor',
};

const SEAT_CATEGORY_LABELS: Record<string, string> = {
  Standard: 'Standart',
  Vip: 'VIP',
  VIP: 'VIP',
  Balcony: 'Balkon',
};

export function translateRole(role?: string | null): string {
  if (!role) return '—';
  return ROLE_LABELS[role] ?? role;
}

export function translateStatus(status?: string | null): string {
  if (!status) return '—';
  return STATUS_LABELS[status] ?? status;
}

export function translateSeatCategory(category?: string | null): string {
  if (!category) return '—';
  return SEAT_CATEGORY_LABELS[category] ?? category;
}