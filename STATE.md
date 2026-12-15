# Proje Durumu (STATE) — HitLine

## Özet
- Oyun: **HitLine** (`com.baranimoley.hitline` · slug: `hitline`)
- Dizin: `c:\Users\90536\Desktop\Projeler\HitLine` *(önceki ad `Hitster` → `HitLine` olarak güncellendi)*
- Teknoloji: React 19 + Vite 6 + Paylaşılan Motor (`shared/`) + Node HTTP/SSE sunucusu (`server/`) + Capacitor yapılandırması (`capacitor.config.json`) + Render (`render.yaml`)
- Güncel Sürüm: **v1.0.0 (kod 1)** · Durum: Web yayında, mobil mağaza kurulumu sırada
- Müzik Kataloğu: **8 oynanabilir paket / 1.550 doğrulanmış şarkı** (`world-hits`: 646, `turkish-hits`: 252, `turkish-rap-oldschool`: 168, `turkish-rap-newschool`: 132, `rock-metal`: 112, `electronic-club`: 92, `turkish-arabesk`: 75, `cinema-tv`: 73) · 13 dinamik tür filtresi · iTunes önizleme + kapak denetimi temiz
- Web: **Canlı** → `https://hitline-yzkp.onrender.com` (GitHub `main` → Render Blueprint otomatik yayın) · Repo: `https://github.com/RecepBaranDivatyali/hitline`
- Mağazalar: Google Play (—) · Apple App Store (—) · Huawei AppGallery (—) · Portföy APK: Henüz yok
- Otomasyon: GitHub + Render Web otomatik yayını aktif; `npm run android:release`, `npm run android:bump`, `.github/workflows/deploy-ios.yml` tanımlı; `android/` ve `ios/` klasörleri henüz başlatılmadı

## Aktif Görev
AKTIF_GOREV: yok
SOHBET_ROLU: yok

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** Tüm kod tarafı görevleri tamamlandı: 8 paket (1.550 şarkı), 13 tür filtresi, cihaz + online ortak tekrar önleme, EN/TR dil desteği, mobil UX cilası ve **Capacitor native Android/iOS hazırlığı** (`src/lib/native.js` köprüsü, arka planda otomatik müzik/SFX duraklatma, Android donanım + mobil web geri tuşu yönetimi, tam yatay/dikey/modal `safe-area` desteği ve native WebView'da otomatik Render API yönlendirmesi — `verify:catalog`, `lint`, 20/20 test, `vite build` PASS). Açık P0/P1 geliştirme görevi yok; yalnızca `android/` ve `ios/` paketleri oluşturulduktan sonra gerçek cihazda son doğrulama kalıyor.
- **Pazarlama:** Henüz başlanmadı — EN (varsayılan) + TR mağaza vitrin metinlerini (`store-metadata.json`), ASO anahtar kelimelerini (World Hits + Turkish Hits + Turkish Rap vurgulu), ekran görüntüsü metin brief'lerini ve HQ için güncellenmiş EN/TR açıklamayı hazırlamak sırada.
- **Yayınlayıcı:** Uygulama logosu (#4 Saul Bass), Git/GitHub deposu (`RecepBaranDivatyali/hitline`) ve Render canlı Web yayını (`https://hitline-yzkp.onrender.com`, otomatik deploy + `/api/ping` 200 OK) tamamlanıp `hq.mjs gonder` ile Genel Müdürlük'e bildirildi. Sırada Capacitor `android/` + `ios/` platformlarını ve imzalı `keystore.properties` / iOS GitHub Secrets kurulumunu yapıp ilk release `.aab`/`.apk` derlemek ve ekran görüntüleri + APK'yı HQ'ya göndermek var.

## Bilinen Sorunlar
- `android/` ve `ios/` Capacitor klasörleri, mağaza kayıtları ve imzalı release APK/AAB henüz oluşturulmadı.

## Son Değişiklikler
- 2026-12-16: Capacitor native Android/iOS hazırlık cilası tamamlandı: `src/lib/native.js` köprüsü eklendi; native WebView (`https://localhost` / `capacitor://localhost`) için otomatik Render sunucu yönlendirmesi (`api.js`), arka plana geçişte müzik/SFX duraklatma + `playsinline` (`useAudioPlayer.js`, `sfx.js`), Android donanım & mobil tarayıcı geri tuşu koruması (`App.jsx`), tüm yönlerde/modallarda `safe-area` cilası (`app.css`) ve 5 yeni birim testi (`tests/native.test.mjs`) eklendi (`verify:catalog`, `lint`, 20/20 test, `vite build` PASS).
- 2026-12-09: Canlı masaüstü & mobil QA denetiminde bulunan 5 UI/UX pürüzü giderildi: mobil kurulum 2 sütunlu paket seçici kırpılması ve ana ekran kart alt satır çakışması çözüldü, `+1 Kart!` rozeti üst-ortaya alınarak `Tur 1` çakışması önlendi, uzun tür etiketleri kısaltıldı, paket modalına yükleniyor durumu ve `TR` zaman çizelgesi kaydırma `aria-label`'ları eklendi (`lint`, 15/15 test, `vite build` PASS).
- 2026-12-09: Kapsamlı mobil UX cilası tamamlandı: dokunmatik zaman çizelgesi ara yuvaları 42–48px parmak dostu hedefe büyütüldü, iOS Safari input auto-zoom engellendi, 360px–600px telefonlar için tam genişlikli kilitleme barı, kompakt pikap/kart/hero ölçüleri, responsive modal bar etiketleri, `overscroll-behavior-y: none` ve `touch-action: manipulation` eklendi (`lint`, 15/15 test, `vite build` PASS).
- 2026-12-09: Ana ekrandaki dönen plak etiketi (`hero-vinyl-label`) üstte `HITLINE`, ortada plak deliği, altta `1954–2025` olacak şekilde delik çakışması giderilerek yenilendi; oyun içi Web Audio ses efektleri (`sfx.js` — snare drumroll, sıcak çift-osilatörlü doğru/çalma/zafer akorları, gerçekçi pikap freni miss) ve görsel reveal/suspense efektleri (ışık süpürmesi, altın/magenta nefes alan hale, kenar flash patlaması) güzelleştirildi (`lint`, 15/15 test, `vite build` PASS).
- 2026-12-09: **Elektronik, Disco & Kulüp** (92 şarkı) ve **Arabesk, Türkü & Yeşilçam** (75 şarkı) paketleri de iTunes'dan canlı doğrulamayla eklendi — toplam **8 paket / 1.550 doğrulanmış şarkı** (hepsi ayrı lazy chunk; `verify:catalog`, `lint`, 15/15 test, `vite build` PASS).
- 2026-12-09: **[Yayınlayıcı]** Git/GitHub deposu (`https://github.com/RecepBaranDivatyali/hitline`) açıldı, `render.yaml` `npm ci --include=dev` düzeltmesiyle Render'da canlı Web yayını (`https://hitline-yzkp.onrender.com` — `/api/ping` 1.383 şarkı, 200 OK) devreye alındı ve Genel Müdürlük portföyüne (`hq.mjs gonder --web --durum`) bildirildi.
- 2026-12-09: **[Yayınlayıcı]** HitLine için seçilen **#4 Saul Bass Kağıt Kesimi** logosu temiz vektör `public/icon.svg` + `assets/icon-1024.png`, `public/icon-512.png`, `public/icon-192.png`, `public/apple-touch-icon.png` setine dönüştürüldü; `index.html`, `public/manifest.json` ve Genel Müdürlük portföyü (`hq.mjs gonder --slug hitline --logo`) güncellendi (`vite build` PASS).
- 2026-12-09: **Rock & Metal Efsaneleri** (112 şarkı) ve **Film & Dizi Müzikleri** (73 şarkı) paketleri iTunes'dan canlı doğrulamayla eklendi (toplam **6 paket / 1.383 şarkı**); tür filtreleri 6'dan **13 türe** genişletildi (`Indie & Alternatif`, `Metal & Punk`, `Funk & Disco`, `Jazz/Reggae/Country`, `Latin/K-Pop`, `Film & Dizi`, `Anadolu Rock` eklendi); tekrar önleme `discardPile` (yanlış/pas geçilen şarkılar) ve **Online Oda ↔ cihaz `localStorage`** senkronizasyonuyla güçlendirildi (`verify:catalog`, `lint`, 15/15 test, `vite build` PASS).
- 2026-12-07: 4 müzik kataloğu `src/shared_catalog_proxy.js` üzerinden dinamik `import()` ile tembel yüklemeye çevrildi (ana paket ~794 kB küçülerek 413 kB'a düştü; her paket ayrı Vite chunk'ı oldu) ve `PackFilterControls` / `HomeScreen` paket kartlarındaki yıl aralığı satır kırması `white-space: nowrap` ile düzeltildi (`lint`, 14/14 test, `vite build` PASS).
- 2026-12-05: Klasör adı `HitLine` olarak hizalandı; 3 sohbet (`Geliştirici`, `Pazarlama`, `Yayınlayıcı`) için `AGENTS.md`, `STATE.md`, `BACKLOG.md` ve `proje.json` güncel durumla devir için hazırlandı.
