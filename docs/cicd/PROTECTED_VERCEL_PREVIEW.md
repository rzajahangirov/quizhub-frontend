# Qorunan Vercel Preview və QuizHub staging relay

## Nəticə və xidmət ünvanı

Backend `https://quizhub-api.duckdns.org/api/v1` və müqavilə `2.0.0-rc.4`. Credential olmadan açıq kataloq sorğusuna birbaşa `403` qaytarılması və TLS sertifikatının etibarlı zəncirlə yoxlanması müşahidə olunub. Bu repo feature budağında qorunan Preview üçün hazırdır. Vercel hesab sessiyası, token və layihə linki yoxlamasında istifadəyə hazır giriş tapılmadığından Preview deploy olunmayıb və **dəqiq Preview HTTPS URL hələ yaranmayıb**.

## Relay davranışı

- Brauzer hər yerdə nisbi `/api/v1` istifadə edir (`VITE_API_BASE_URL`, `.env.production` və `.env.staging`; səhv dəyər və `VITE_PRODUCT_V2_MOCK=true` build-i dayandırır). Sorğular `credentials: 'include'` ilə gedir; same-origin yolda bu, `'same-origin'` ilə eyni cookie-ləri göndərir. Vercel Node.js Web handler `api/v1/[...path].ts` bütün bu API əməliyyatlarını vahid server relay-inə daxil edir. SPA fallback `/api` marşrutlarına aid deyil.
- Yeganə upstream `https://quizhub-api.duckdns.org`-dur. Relay metod və URL path formasını yoxlayır, query ardıcıllığını qoruyur, upstream redirect-i izləməz və müştəriyə upstream host seçdirmir.
- `vercel.json` `/api/v1/:path*` sorğularını `api/quizhub-relay.ts` funksiyasına `__quizhub_path` parametri ilə yönləndirir (`[...path]` faylı Next.js-dən kənarda yalnız bir seqmenti tuturdu). Relay Preview və Production mühitlərində, yalnız `QUIZHUB_STAGING_RELAY_ENABLED=true` olanda işləyir. Request origin-i request host və təsdiqlənmiş siyahı ilə eyni olmalıdır. Dəyişiklik edən metodlar `Origin` tələb edir. App `Authorization`, `quizhub_refresh`, etibarlı `Origin`, content type və seçilmiş conditional header-lər ötürülür. Müştəri gateway credential-i, Vercel sessiya cookie-si və forwarded header-lər upstream-ə ötürülmür.
- Refresh cookie ayrı-ayrı `Set-Cookie` sətrləri ilə ötürülür. `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth` yoxlanır və `Domain` olan refresh cookie qəbul olunmur. Bu host-only cookie-ni Preview-a bağlayır. Auth rədd cavabları, retry statusu və binary export üçün `Content-Type` və `Content-Disposition` saxlanır.
- Upload və download Web Stream şəklində ötürülür. Multipart sərhədi, binary bytes, statuslar və live polling query-ləri saxlanır. API cavabları `private, no-store` və CDN no-store başlıqları ilə qaytarılır.

## Vaxt limiti və header adı

- Relay backend-i 55 saniyə gözləyir (`maxDuration` 60). Real Gemini ilə 7 sual 45 s, 20 sual 71 s çəkdi. Ona görə Preview-da təxminən 10 sualdan çox AI hazırlığı 504 `STAGING_UPSTREAM_TIMEOUT` ala bilər; backend-in öz limiti 180 s-dir. Bu, yalnız Preview yoluna aiddir.
- `QUIZHUB_STAGING_GATEWAY_HEADER` yalnız `X-QuizHub-…` formasında qəbul olunur (`^x-quizhub-[a-z0-9-]{1,50}$`). Caddy başqa adla yoxlayırsa, server tərəfində ad dəyişdirilməli və ya yeni ad razılaşdırılmalıdır.
- Relay forwarded header-ləri ötürmür. Backend-in giriş limiti (`getRemoteAddr()` üzrə 5/15 dəq) bütün Preview istifadəçiləri üçün ortaq olur.

## Limitlər

| Funksiya | QuizHub | Preview |
|---|---|---|
| Bank/sual CSV idxalı | 2 MiB | Standart request limiti daxilindədir |
| Media yükləmə | 5 MiB | Təxminən 4.5 MB ümumi body həddinə multipart overhead də daxildir. Tam backend həddi standart Vercel limitini keçir |
| AI PDF/DOCX | 10 MiB fayl və 11 MiB multipart body | Standart limit üzərindəki fayllar 413 alır. Relay 11 MiB backend həddini daha yuxarı qaldırmır |
| CSV/XLSX/PDF və şəkillər | Format və məlumat həcmindən asılıdır | Cavab buffer olmadan stream olunur. Lokal 6 MiB binary fixture keçib. Real Vercel yolunda böyük fayl və platformanın tətbiq etdiyi cavab həddi ayrıca ölçülməlidir |

Vercel Node.js üçün 20 MiB inbound public beta `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1` və 4 GB Performance Memory tələb edir. Mövcud planın dəstəyi və xərci sahib tərəfindən yoxlanmalıdır. Bu seçim avtomatik aktivləşdirilməyib. Backend və Caddy limitləri yerində qalır. Request Vercel ingress tərəfindən rədd edilərsə platforma öz 413 cavabını qaytara bilər. [Funksiya limitləri](https://vercel.com/docs/functions/limitations), [20 MiB beta](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib), [Vercel streaming](https://vercel.com/kb/guide/what-is-streaming)

## Sahib üçün dəqiq Preview addımları

1. Vercel layihəsinin mövcud project və team-ini seçin. **Settings → Deployment Protection → Vercel Authentication → Standard Protection** aktivliyini yoxlayın. Deploy-dan əvvəl bu qapı hazır olmalıdır. Bu budaq üçün konfiqurasiya Git-based auto-deploy-u söndürür.
2. Dashboard-da dəyişənləri yalnız **Preview** mühitinə əlavə edin. Lazım gəlsə scope-u bu budaqla məhdudlaşdırın.

   | Ad | Dəyər və məqsəd |
   |---|---|
   | `VITE_PRODUCT_V2_MOCK` | `false`. Build komandasının özü də false tətbiq edir |
   | `QUIZHUB_STAGING_RELAY_ENABLED` | Yalnız qorunan Preview gateway hazır olanda `true` |
   | `QUIZHUB_STAGING_GATEWAY_HEADER` | Caddy-də artıq razılaşdırılmış xüsusi header adı, məsələn `X-QuizHub-Staging-Gateway`. Handoff paketində ad göstərilmədiyi üçün server agenti faktiki adı təsdiqləməlidir |
   | `QUIZHUB_STAGING_GATEWAY_SECRET` | Caddy-dəki eyni məxfi credential. **Sensitive**, yalnız server tərəfində |
   | `QUIZHUB_RELAY_ORIGINS` | İstəyə bağlı təsdiqlənmiş tam HTTPS origin-lər, vergüllə (köhnə ad `QUIZHUB_PREVIEW_ORIGINS` də qəbul olunur). Deployment-in `VERCEL_URL` dəyəri və Production-da `VERCEL_PROJECT_PRODUCTION_URL` (məsələn `quizhub-frontend-sigma.vercel.app`) avtomatik qəbul olunur |
   | `VERCEL_SUPPORT_LARGE_REQUEST_BODY` | İstəyə bağlı beta. Yalnız 4 GB dəstəyi, xərc və real Preview testi təsdiqlənəndə |
3. Frontend CI/CD qovluğunda `npx vercel login` işlədin və browser təsdiqini öz hesabınızla tamamlayın. `npx vercel link` ilə **mövcud** QuizHub layihəsini seçin. `git branch --show-current` nəticəsində `feature/cicd-production-pipeline` yoxlayın. Sonra `npx vercel deploy` işlədin. `--prod` istifadə etməyin. [Vercel CLI Preview](https://vercel.com/docs/projects/deploy-from-cli), [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)
4. CLI-dən çıxan unikal HTTPS Preview URL-ni qeyd edin. Server agentinə yalnız həmin origin-i, razılaşdırılmış **header adını** və gateway konfiqurasiyasının statusunu bildirin. Məxfi dəyəri hesabat, Git, query, CLI arqumenti və ya `VITE_` dəyişəni ilə ötürməyin.
5. Caddy relay credential-i doğruladıqdan sonra onu Spring request-indən silməlidir. Qonaq/public API də Caddy gateway qaydasını keçməlidir. Mövcud birbaşa 403 qapısı saxlanır. Spring `APP_ALLOWED_ORIGINS` yalnız təsdiqlənmiş konkret Preview HTTPS origin-i qəbul edir və `APP_AUTH_COOKIE_SECURE=true` qalır. Origin header təhlükəsizlik credential-i kimi ayrıca istifadə olunmur.
6. İnkoqnito pəncərədə girişsiz Preview-un Vercel login/protection göstərdiyini yoxlayın. Sonra səlahiyyətli hesabla Preview-a daxil olub kataloq, login, reload/refresh rotation, logout, guest play, 2 MiB altı fayl, export və iki iştirakçı ilə live polling yoxlayın. Proqram sessiyasının cookie dəyərlərini qeyd etmədən flag-ləri və `private, no-store`-u yoxlayın. Böyük upload/export sınağı ayrıca fixture ilə aparılır. [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection)

## Növbəti yoxlama

Local Vitest relay müqaviləsini sintetik upstream ilə yoxlayır. GitHub real Playwright suite disposable Spring Boot və PostgreSQL ilə işləyir. Bu iki sübut Vercel hesabı, Caddy gateway credential-i və təsdiqlənmiş unikal Preview origin olmadan canlı zənciri tam təsdiqləmir. Mövcud production Vercel deploy və EC2 staging qorunur.
