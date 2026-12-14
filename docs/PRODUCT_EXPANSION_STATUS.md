# QuizHub v2 — Frontend çatdırılma vəziyyəti

**Mərhələ:** 3 — Product Expansion Finalization. **Son yeniləmə:** 14 dekabr 2026. Sahibin review-u gözlənilir; merge və deploy edilməyib.

## Deploy edilmiş backend inteqrasiyası (14 dekabr 2026)

- API bazası `VITE_API_BASE_URL` ilə verilir (`src/lib/apiBase.ts`); production və staging-də `/api/v1` (nisbi, same-origin). Komponentlərdə API ünvanı yoxdur, bunu unit test yoxlayır.
- `vercel.json`: SPA fallback `/api` yollarını tutmur, build mock-suz gedir, `main`-ə hər push production-u avtomatik deploy edir (https://quizhub-frontend-sigma.vercel.app), `feature/cicd-production-pipeline` budağından avtomatik deploy yoxdur. Staging API gateway credential-i olmadan 403 qaytardığı üçün birbaşa rewrite yoxdur; Preview API-yə `feature/cicd-production-pipeline` budağındakı server relay ilə çatır.
- Sorğular `credentials: 'include'` ilə gedir; refresh cookie `HttpOnly`, `Secure`, `SameSite=Strict` olaraq qalır, localStorage-a köçürülmür.
- Mock yalnız dev serverdə işləyir; `VITE_PRODUCT_V2_MOCK=true` ilə build dayandırılır.
- **Remote inteqrasiya PENDING:** `https://quizhub-api.duckdns.org` bütün yollara 403 qaytarır (Caddy, staging girişi məhdudlaşdırılıb). Real brauzer testləri remote-a qarşı icra edilməyib.

## Budaq və müqavilə

- Budaq `feature/product-expansion-v2`. `main` `daaf7aca42b4820156c16a2b459a95335685fc2b` commit-ində dəyişməz qalıb.
- Finalization commitləri: `35ad857` (UI və rc.3), `78467b5` (real E2E: esse autosave, qiymət təfərrüatı, yükləmələr, tarixçə filtrləri, dəvət, admin), `a733d8a` (rc.4 müqavilə), `2a52afe` (real E2E: kataloq, bank, müqayisə, moderasiya, autosave) və status commit-i.
- [OpenAPI 2.0.0-rc.4](api/product-expansion-v2.openapi.yaml) backend nüsxəsi ilə bayt-bayt eynidir. SHA-256 `d2e181945bb6d3437937650b3567ebc8db1c4465eaea2a14f8bcfd1791e99585`. 113 yol, 131 əməliyyat; hamısı backend marşrutlarına uyğundur.
- [Spesifikasiya](PRODUCT_EXPANSION_V2.md), [qərarlar](PRODUCT_EXPANSION_DECISIONS.md), [canlı protokol](api/live-events.md). Miqrasiyalar və DBML backend repo-sundadır ([V14–V16 daxil](https://github.com/rzajahangirov/quizhub-backend/tree/feature/product-expansion-v2/docs)).

## Yoxlama (14.12.2026)

| Əmr / mühit | Nəticə |
|---|---|
| `npm test` | 10 keçdi |
| `npm run build` (`tsc --noEmit` + Vite) | Uğurlu |
| `npx playwright test --config playwright.mock.config.ts --workers=1` (port 5184, opt-in mock) | **8 keçdi** |
| Real Chrome, `e2e/quizhub.spec.ts` | **2 keçdi** — v1 qonaq, resume, CSV, server taymeri |
| Real Chrome, `e2e/product-expansion.spec.ts` | **3 keçdi** — mobil ranked/məşq, ixrac, esse autosave, qiymət təfərrüatı, XLSX/PDF imzası, tarixçə filtrləri, canlı dəvət və inbox, AI 503, iki iştirakçılı reconnect |
| Real Chrome, `e2e/admin-expansion.spec.ts` | **1 keçdi** — UI-dən dayandırma/bərpa, köhnə JWT və refresh rədd edilir, müəllim `/admin`-də 403 görür |
| Real Chrome, `e2e/finalization.spec.ts` | **3 keçdi** — kataloq müddət × tip, versiya müqayisəsi və variant sayları, bank CSV idxalı və köçürmə, şikayət → gizlətmə → bərpa |
| Real Chrome, `e2e/autosave.spec.ts` | **1 keçdi** — tək saxlanma, son redaktə, keçidin gözləməsi, reload sonrası mətn |
| Backend `mvnw.cmd -o -B -ntp clean verify` | 60 keçdi (backend statusuna baxın) |

**Real mühit:** production build `npx vite preview --port 5193` ilə (`QUIZHUB_PROXY_TARGET=http://127.0.0.1:8083`), `QUIZHUB_E2E_BASE_URL=http://localhost:5193`. Backend V13 sintetik bazasından V16-ya yüksəldilmiş jar idi. Production build-də mock adapter heç vaxt aktiv olmur (`import.meta.env.DEV` şərti). Backend login limiti IP üzrə 15 dəqiqədə 5 cəhddir; hər real spec faylı təzə başladılmış backend-də bu limitə sığır, fayllar arasında disposable backend yenidən başladılıb. Admin ssenariləri yalnız proses mühitindəki `QUIZHUB_E2E_ADMIN_EMAIL` və `QUIZHUB_E2E_ADMIN_PASSWORD` ilə işləyir; sintetik parol heç yerdə saxlanmayıb.

Bu sessiyada əvvəlki agentin heç vaxt icra edilməmiş üç E2E iddiası düzəldildi: label-in içində olan `<select>` `combobox` rolu ilə tapılır, tarixçə sətri başlıq mətni və bal linki ilə yoxlanır, səhv rol üçün yönləndirmə deyil, yerində 403 vəziyyəti gözlənilir. UI mənbə kodu dəyişdirilməyib.

## Qəbul meyarları

| ID | Status | Frontend sübutu |
|---|---|---|
| V2-001–003 | DONE | Rol marşrutları, tələbə hesabı, cəhd tokeni; admin E2E-də yerində 403. |
| V2-004 | DONE | Real Chrome kataloq filtrləri, o cümlədən boş kombinasiya; backend sərhədləri 300/301/900/901. |
| V2-005 | DONE | Seçilmişlər və reytinq. |
| V2-006 | DONE | Real Chrome bank CSV idxalı və başqa banka köçürmə (yeni ID-lər). |
| V2-007–008 | DONE | Tipli redaktor və player, çəkili nəticə. |
| V2-009 | DONE | Backend sərhəd matrisi; UI parametrləri mövcuddur. |
| V2-010 | DONE | Real Chrome debounce autosave ssenarisi. |
| V2-011 | DONE | Real Chrome sinif/tapşırıq filtrləri; backend rekord qaydası. |
| V2-012–014 | DONE | Backend sabit saat testləri; UI server sırasını göstərir. |
| V2-015–016 | DONE | Sinif və tapşırıq axını. |
| V2-017 | DONE | Real Chrome qiymət təfərrüatı və XLSX/PDF yükləməsi. |
| V2-018–020 | DONE | Real Chrome iki iştirakçılı canlı oyun. |
| V2-021 | DONE | Real Chrome versiya müqayisəsi (`Orta faiz 100 / 50`) və `1 / 1` variant sayı. |
| V2-022 | DONE | Bank idxalı və sinif XLSX/PDF real Chrome-da. |
| V2-023 | DONE | UI PNG/JPEG/WebP qəbul edir; backend WebP və canlı media testləri. |
| V2-024 | DONE | Player 20 saniyədən bir heartbeat və opt-in hadisələr göndərir; backend siqnal testləri. |
| V2-025 | DONE | Real Chrome dəvət, dedupe və inbox → `/live/{pin}`. |
| V2-026 | DONE | UI 503 vəziyyəti və tövsiyə formaları; 14 dekabrda real Gemini ilə brauzerdə yoxlandı: sual təklifi, qaralamaya əlavə, esse tövsiyəsi. Gözləmə zamanı düymə "Hazırlanır…" yazır, tövsiyə abzaslarını saxlayır. Real-backend E2E (`product-expansion.spec.ts`) AI ayarları olmayan backend gözləyir. |
| V2-027 | DONE | Real Chrome dayandırma/bərpa və şikayət → moderasiya → bərpa. |
| V2-028 | DONE | V13 → V16 yüksəldilmiş backend üzərində real ssenarilər. |
| V2-029 | DONE | Hər iki budaq GitHub-da. |

**Yekun: 29 DONE.**

## Lokal rejim

- Mock: `npm ci`, `$env:VITE_PRODUCT_V2_MOCK='true'`, `npm run dev`. Fixture hesabları `student@quizhub.test`, `teacher@quizhub.test`, fixture parolu `fixture-only-passphrase` (yalnız mock adapter üçün).
- Real: `$env:VITE_PRODUCT_V2_MOCK='false'`, `$env:QUIZHUB_PROXY_TARGET='http://127.0.0.1:8080'`, `npm run dev`. Backend `APP_ALLOWED_ORIGINS` frontend origin-i ilə eyni olmalıdır.
- `main` budaqlarına toxunulmayıb. Merge və production deploy edilməyib. Təxirə salınan təhlükəsizlik/infrastruktur işləri bu mərhələyə daxil deyil.
