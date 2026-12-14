# Biletliyoz — Etkinlik, Biletleme ve Koltuk Rezervasyon Sistemi

Etkinliklerin oluşturulup yayınlandığı, salon oturma planı üzerinden **SignalR** ile anlık koltuk kilitleme yapılabilen, **Idempotent** ödeme sonrasında tek kullanımlık **QR bilet** üreten, kapı giriş doğrulaması ve organizatör satış raporlaması sunan uçtan uca tam yığın (full-stack) web uygulaması.

## Canlı Bağlantılar

| Bileşen | Adres | Açıklama |
| :--- | :--- | :--- |
| **Web Uygulaması (Frontend)** | https://biletliyoz.vercel.app | React + TypeScript arayüzü (Vercel) |
| **REST API & Swagger UI** | https://etkinlik-biletleme-ve-koltuk-rezervasyon.onrender.com/swagger | Etkileşimli API dokümantasyonu (Render) |
| **Sağlık Kontrolü (Health)** | https://etkinlik-biletleme-ve-koltuk-rezervasyon.onrender.com/health | Sunucu canlılık durumu |

---

## Temel Özellikler

* **Kimlik Doğrulama & Rol Tabanlı Yetkilendirme (RBAC):** `Customer`, `Organizer` ve `Admin` rolleri, JWT Bearer & Refresh Token yönetimi, şifre değişikliğinde mevcut oturumların geçersiz kılınması ve hız sınırlama (Rate Limiting).
* **Etkinlik, Mekan, Salon ve Seans Yönetimi:** Salon oturma kategorileri (`Standard`, `Vip`, `Balcony`), dinamik arama, şehir/kategori/organizatör/tarih/fiyat filtreleme ve organizatör bazlı sahiplik izolasyonu.
* **Gerçek Zamanlı Koltuk Kilitleme & Süre Dolumu:** `SignalR` (`SeatHub`) üzerinden eşzamanlı koltuk kilitleme/serbest bırakma, eşzamanlılık (race condition) koruması ve `Hangfire` + `Outbox Pattern` ile otomatik rezervasyon süre dolumu ve tekil bildirim üretimi.
* **Idempotent Ödeme, QR Bilet & İade:** `Idempotency-Key` başlığı ile mükerrer ödeme engeli, her koltuk için benzersiz doğrulama kodlu tek kullanımlık QR bilet üretimi, kapı doğrulama ve bilet iadesinde koltuğun anında tekrar satışa açılması.
* **Organizatör Paneli & CSV Raporlama:** Etkinlik bazlı doluluk/gelir özetleri ve tek tıkla CSV satış raporu dışa aktarımı.

---

## Teknoloji Yığını ve Mimari

Backend tarafı **Clean Architecture** ve **CQRS (MediatR)** desenleriyle katmanlı olarak tasarlanmış, frontend tarafı ise bileşen tabanlı SPA mimarisiyle geliştirilmiştir.

* **Backend:** .NET 8, ASP.NET Core Web API, Entity Framework Core, MediatR, FluentValidation, SignalR, Hangfire, Swashbuckle (OpenAPI 3.0.4)
* **Veritabanı:** PostgreSQL (Code-First Migration yapısı)
* **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand
* **Test & Dağıtım:** xUnit (Unit, Integration, Architecture testleri), Vitest, Docker & Docker Compose, GitHub Actions CI, Render & Vercel

### Proje Klasör Yapısı

```text
BiletlemeSistemi/
├── src/
│   ├── Ticketing.Domain/           # Varlıklar, enumlar ve temel iş kuralları
│   ├── Ticketing.Application/      # CQRS komut/sorguları, DTO'lar ve doğrulayıcılar
│   ├── Ticketing.Infrastructure/   # SignalR, Hangfire, Outbox, JWT ve e-posta/CSV servisleri
│   ├── Ticketing.Persistence/      # EF Core DbContext, yapılandırmalar ve migrationlar
│   └── Ticketing.WebApi/           # REST API controller'ları, middleware ve Swagger
├── tests/
│   ├── Ticketing.UnitTests/        # Birim testleri
│   ├── Ticketing.IntegrationTests/ # Uçtan uca API ve veritabanı testleri
│   └── Ticketing.ArchitectureTests/# Katman bağımlılık kuralları testleri
├── frontend/                       # React + TypeScript kullanıcı arayüzü
├── docs/                           # OpenAPI şeması ve sürümleme dokümantasyonu
└── docker-compose.yml              # Çoklu konteyner kurulum dosyası
```

---

## Yerel Kurulum ve Çalıştırma

### 1. Backend Uygulaması

```bash
dotnet restore
dotnet ef database update --project src/Ticketing.Persistence --startup-project src/Ticketing.WebApi
dotnet run --project src/Ticketing.WebApi
```

### 2. Frontend Uygulaması

```bash
cd frontend
npm install
npm run dev
```

### 3. Otomatik Testlerin Çalıştırılması

```bash
# Backend testleri
dotnet test --verbosity minimal

# Frontend testleri
cd frontend && npm test -- --run
```

---

## Demo Test Hesapları

| Rol | E-posta Adresi | Parola |
| :--- | :--- | :--- |
| **Müşteri (`Customer`)** | `user@ticketing.com` | `User123!` |
| **Organizatör (`Organizer`)** | `organizer@ticketing.com` | `Organizer123!` |