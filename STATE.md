# Proje Durumu (STATE) — HitLine

## Özet
- Oyun: **HitLine** (`com.baranimoley.hitline` · slug: `hitline`)
- Dizin: `c:\Users\90536\Desktop\Projeler\HitLine` *(önceki ad `Hitster` → `HitLine` olarak güncellendi)*
- Teknoloji: React 19 + Vite 6 + Paylaşılan Motor (`shared/`) + Node HTTP/SSE sunucusu (`server/`) + Capacitor yapılandırması (`capacitor.config.json`) + Render (`render.yaml`)
- Güncel Sürüm: **v1.0.0 (kod 1)** · Durum: Geliştirme çekirdeği tamamlandı, ilk yayın/kurulum aşamasında
- Müzik Kataloğu: **6 oynanabilir paket / 1.383 doğrulanmış şarkı** (`world-hits`: 646, `turkish-hits`: 252, `turkish-rap-oldschool`: 168, `turkish-rap-newschool`: 132, `rock-metal`: 112, `cinema-tv`: 73) · 13 dinamik tür filtresi · iTunes önizleme + kapak denetimi temiz
- Web: Henüz canlı web bağlantısı (`render.yaml`) yayınlanmadı
- Mağazalar: Google Play (—) · Apple App Store (—) · Huawei AppGallery (—) · Portföy APK: Henüz yok
- Otomasyon: `npm run android:release`, `npm run android:bump`, `.github/workflows/deploy-ios.yml`, `render.yaml` tanımlı; `.git`, `android/` ve `ios/` klasörleri henüz başlatılmadı

## Aktif Görev
AKTIF_GOREV: Git/GitHub deposu kurulumu + Render canlı Web yayını + HQ bildirimi
SOHBET_ROLU: Yayınlayıcı
- [x] `.gitignore` ve `render.yaml` güvenlik/konfigürasyon kontrolü
- [ ] Git deposunu başlat ve GitHub'a push'la
- [ ] Render üzerinde canlı Web servisini yayınla
- [ ] Canlı URL'yi doğrula ve `hq.mjs gonder` ile Genel Müdürlük'e bildir

## Sohbetler Arası Devir (Kaldığımız Yerler)
- **Geliştirici:** Çekirdek oyun (Parti / Solo / Günlük / Oda Kodu Çoklu Oyuncu), 6 paket (1.383 şarkı: World Hits, Turkish Hits, Turkish Rap Old/New School, Rock & Metal, Cinema & TV), 13 tür filtresi, cihaz + online oda ortak tekrar önleme (`discardPile` dahil, 500 şarkılık FIFO hafıza), dinamik `import()` tembel yükleme ve `EN` varsayılan + `TR` arayüz tamamlandı (`verify:catalog`, `lint`, 15/15 test, `vite build` PASS). Açık P0 hata yok.
- **Pazarlama:** Henüz başlanmadı — EN (varsayılan) + TR mağaza vitrin metinlerini (`store-metadata.json`), ASO anahtar kelimelerini (World Hits + Turkish Hits + Turkish Rap vurgulu), ekran görüntüsü metin brief'lerini ve HQ için güncellenmiş EN/TR açıklamayı hazırlamak sırada.
- **Yayınlayıcı:** Uygulama logosu (#4 Saul Bass kağıt-kesim tasarımı) vektör `public/icon.svg`, PNG seti (`assets/icon-1024.png`, `public/icon-512.png`, `public/icon-192.png`, `public/apple-touch-icon.png`) ve Genel Müdürlük portföyüne (`hq.mjs gonder --logo`) işlendi. Sırada Git/GitHub deposunu başlatmak (`git init`), Render'da canlı Web yayını açmak, Capacitor `android/` + `ios/` platformlarını ve imzalı `keystore.properties` / iOS GitHub Secrets kurulumunu yapıp ilk release `.aab`/`.apk` derlemek var.

## Bilinen Sorunlar
- Klasörde henüz Git deposu (`.git`) ile `android/` ve `ios/` klasörleri başlatılmamış.
- Web canlı adresi, mağaza kayıtları ve imzalı release APK/AAB henüz oluşturulmadı.

## Son Değişiklikler
- 2026-12-09: **[Yayınlayıcı]** HitLine için seçilen **#4 Saul Bass Kağıt Kesimi** logosu temiz vektör `public/icon.svg` + `assets/icon-1024.png`, `public/icon-512.png`, `public/icon-192.png`, `public/apple-touch-icon.png` setine dönüştürüldü; `index.html`, `public/manifest.json` ve Genel Müdürlük portföyü (`hq.mjs gonder --slug hitline --logo`) güncellendi (`vite build` PASS).
- 2026-12-09: **Rock & Metal Efsaneleri** (112 şarkı) ve **Film & Dizi Müzikleri** (73 şarkı) paketleri iTunes'dan canlı doğrulamayla eklendi (toplam **6 paket / 1.383 şarkı**); tür filtreleri 6'dan **13 türe** genişletildi (`Indie & Alternatif`, `Metal & Punk`, `Funk & Disco`, `Jazz/Reggae/Country`, `Latin/K-Pop`, `Film & Dizi`, `Anadolu Rock` eklendi); tekrar önleme `discardPile` (yanlış/pas geçilen şarkılar) ve **Online Oda ↔ cihaz `localStorage`** senkronizasyonuyla güçlendirildi (`verify:catalog`, `lint`, 15/15 test, `vite build` PASS).
- 2026-12-07: 4 müzik kataloğu `src/shared_catalog_proxy.js` üzerinden dinamik `import()` ile tembel yüklemeye çevrildi (ana paket ~794 kB küçülerek 413 kB'a düştü; her paket ayrı Vite chunk'ı oldu) ve `PackFilterControls` / `HomeScreen` paket kartlarındaki yıl aralığı satır kırması `white-space: nowrap` ile düzeltildi (`lint`, 14/14 test, `vite build` PASS).
- 2026-12-05: Klasör adı `HitLine` olarak hizalandı; 3 sohbet (`Geliştirici`, `Pazarlama`, `Yayınlayıcı`) için `AGENTS.md`, `STATE.md`, `BACKLOG.md` ve `proje.json` güncel durumla devir için hazırlandı.
- 2026-12-05: Tam müzik & UI denetimi tamamlandı: 4 paket **1.198 doğrulanmış şarkıya** temizlendi (1198/1198 canlı önizleme `200 OK`, 0 hatalı eşleşme), mobil başlık (`390px`) taşması, pikap kolu hizası, `TR` çeviri eksikleri (onyıl/tür/buton) ve `reveal` kart düzeni onarıldı (`14/14` test, `lint`, `build` PASS).
- 2026-12-05: **Türkçe Hit'ler** (252), **Türkçe Rap: Old School** (168) ve **Türkçe Rap: New School** (132) paketleri, dinamik **Tür Filtresi**, Türkçe fuzzy eşleşme ve paket bazlı tekrar önleme eklendi.
- 2026-12-04: Varsayılan dil otomatik İngilizce (`EN`) yapıldı, yan yana duran ve fareyle araları açılan `TimelineBoard` ve çok kartlı kaydırma düzeltmesi uygulandı.
- 2026-12-03: HitLine v1.0.0 çekirdeği kuruldu, dünya hitleri kataloğu genişletildi, yanlış yılda bonus jeton verilmemesi kuralı eklendi ve Genel Müdürlük portföyüne kaydedildi.
