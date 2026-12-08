# API Versiyonlama ve OpenAPI TypeScript Client Stratejisi

## 1. API Versiyonlama Stratejisi

Biletleme Sistemi API'si **URI Path Versioning** stratejisini uygular:

* Aktif ana sürüm: `/api/v1/...` (ör. `/api/v1/events`, `/api/v1/reservations`, `/api/v1/payments`).
* **Breaking Change Politikası:** Mevcut response alanlarının silinmesi, veri tipinin değiştirilmesi veya zorunlu yeni request alanı eklenmesi yeni majör sürüm (`/api/v2/...`) gerektirir.
* **Non-Breaking Değişiklikler:** Yeni opsiyonel alanlar veya yeni endpoint'ler mevcut `v1` altında geriye dönük uyumlu şekilde eklenir.
* **Deprecation:** Eski sürüm kullanımdan kaldırılmadan önce `Deprecation` ve `Sunset` HTTP başlıklarıyla istemcilere önceden bildirilir.

## 2. OpenAPI Şeması

Uygulama geliştirme ortamında çalıştırıldığında OpenAPI 3.0 dokümanı şu adreslerden erişilebilir:

* Swagger UI: `http://localhost:5291/swagger`
* OpenAPI JSON: `http://localhost:5291/swagger/v1/swagger.json`

## 3. TypeScript Client Üretim Araçları Karşılaştırması

Frontend (React + TypeScript + TanStack Query + Axios) tarafında DTO ve API çağrılarını manuel tekrar yazmamak için üç ana araç değerlendirilmiştir:

| Araç | Artıları | Eksileri | Öneri |
| :--- | :--- | :--- | :--- |
| **Orval** | Doğrudan **Axios + TanStack Query (React Query)** hook'ları ve TypeScript tipleri üretir, hafif ve modern. | Yalnızca TypeScript ekosistemi içindir. | **Birincil öneri (React + TanStack Query ile uyumlu)** |
| **OpenAPI Generator** | 50+ dil desteği, olgun topluluk. | Java (JVM) gerektirir, üretilen kod daha ağır olabilir. | Çok dilli istemci gerektiğinde |
| **NSwag** | .NET ekosistemine yerel entegrasyon (`nswag.json`). | TanStack Query hook üretimi yerleşik değildir. | Saf TypeScript/C# client için |

### Orval ile Hızlı Client Üretimi (Örnek)

Frontend projesinde:

```bash
npm install -D orval
npx orval --config ./orval.config.ts
```

Örnek `orval.config.ts`:

```ts
import { defineConfig } from 'orval';

export default defineConfig({
  ticketingApi: {
    input: 'http://localhost:5291/swagger/v1/swagger.json',
    output: {
      mode: 'tags-split',
      target: './src/api/generated',
      schemas: './src/api/model',
      client: 'react-query',
      httpClient: 'axios',
    },
  },
});
```
