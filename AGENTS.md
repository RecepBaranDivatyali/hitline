# AGENTS.md — HitLine

<!-- HQ-KURAL-KITAPCIGI:BASLA -->
## 0. Kullanıcı Profili ve İletişim İlkeleri (Gezgin Standardı)
1. **Sade ve Samimi Türkçe:** Karmaşık teknik jargon ve ham hata yığını yok; durumu günlük hayat diliyle kısa ve net özetle.
2. **"Tık Tık" Yol Tarifi:** Kullanıcının dışarıda (Play Console, App Store Connect, Vercel vb.) işlem yapması gerekiyorsa adım adım, buton adıyla tarif et. Kod veya komutla yapabileceğin hiçbir şeyi kullanıcıya yaptırma.
3. **Karar Yükünü Alma:** Kullanıcıyı teknik seçenekler arasında boğma; en güvenli ve doğru yolu gerekçesiyle öner.
4. **Sakin ve Güven Veren Ton:** Hata çıktığında panik yaratma; nedenini sade biçimde anlatıp çözümü kontrol altında tut.
5. **UX ve Tasarım Hassasiyeti:** Mobil ve masaüstünde yazılar taşmamalı, butonlar rahat basılmalı, akış pürüzsüz olmalı.
6. **Koruyucu Kalkan:** Veri kaybını, yanlış dosya silmeyi ve gizli anahtar sızmasını engelle; kontrollü ilerle.
7. **Kör Kütük İtaat Yok (Dürüst Danışman Filtresi):** Bir fikir performans, güvenlik, UX veya mağaza kuralları açısından risk taşıyorsa ya da daha sağlam bir yolu varsa nazikçe ve gerekçesiyle daha iyi alternatifi öner.

## 1. Üç Sohbet Görev Ayrımı ve Kesin Sınırlar
Kullanıcı bu projeyi **3 ayrı sohbet** üzerinden yönetir. Her sohbet yalnızca kendi alanını düzenler:
- **Geliştirici Sohbeti (Kod & Özellik & Hata Onarımı):** Uygulama kaynak kodu, yeni özellikler, hata/güvenlik/performans onarımları, i18n kodlaması ve test/derleme doğrulaması. **Yapmaz:** Mağazaya doğrudan yükleme/yayın veya pazarlama/ASO kampanyası. Sürüm hazır olunca `STATE.md` / `BACKLOG.md` ile **Yayınlayıcı**'ya devreder.
- **Pazarlama Sohbeti (ASO & Büyüme & Vitrin Metinleri):** Büyüme, sosyal medya, indirme/dönüşüm stratejileri, ASO anahtar kelimeleri, EN (varsayılan) + TR vitrin metinleri (`store-metadata.json` veya pazarlama metinleri) ve tanıtım videoları. Tüm sosyal medya içerikleri **Imoley Studio** 6 resmi hesabı için üretilir: **EN** (`@imoleystudio` — YouTube, Instagram, TikTok · link: `baranimoley-projeler.vercel.app/?lang=en`) ve **TR** (`@imoleystudiotr` — YouTube, Instagram, TikTok · link: `baranimoley-projeler.vercel.app/?lang=tr`). **İlk video standardı:** Roamo (eski Gezgin) `Vibe Coding Diary / Vibe Coding Günlüğü` serisi formatında (9:16 dikey, 24–30 sn, koyu grid tema + 3B telefon canlı ekran kaydı + nöral seslendirme + kısık telifsiz müzik, EN+TR, filigransız; referans: `Gezgin\pazarlama-ciktilari\roamo-tiktok-en-final.mp4` ve `roamo-tiktok-tr-final.mp4`; çıktı `.gitignore`'lu `pazarlama-ciktilari/`). **Yapmaz:** Uygulama kaynak koduna (`src/`, `android/`, `ios/`, `core/`, `server/` vb.) dokunmaz ve mağazaya doğrudan yükleme yapmaz. Çıktısını `STATE.md` / `BACKLOG.md` ile **Yayınlayıcı**'ya devreder.
- **Yayınlayıcı Sohbeti (Release & Mağaza & Web & HQ):** Sürüm numarası artırma, imzalı Android `.aab`/`.apk` derlemeleri, **Web (Vercel/Render) + Google Play + Huawei AppGallery doğrudan yayını** (`hq.mjs yayinla` veya projenin kendi betiği), iOS CI (`deploy-ios.yml`), mağaza görselleri/ekran görüntüleri, mağaza vitrin senkronizasyonu, mağaza inceleme takibi ve **her güncellemede zorunlu** Genel Müdürlük portföy bildirimi (`hq.mjs gonder`). Genel Müdürlük sohbetinde ayrıca onay beklemez; tüm aktif platformları kendisi takip edip günceller. **Yapmaz:** Kaynak kodda büyük özellik değişikliği, debug/imzasız veya düşük sürüm kodlu paket yayını. Kod/hata ihtiyacını **Geliştirici**'ye, vitrin metni eksiğini **Pazarlama**'ya devreder.

**Sınır Koruma Kuralı:** Mevcut sohbetin rol sınırını aşan bir istek gelirse başka rolün dosyalarına doğrudan girme; *"Bu iş [Geliştirici / Pazarlama / Yayınlayıcı] sohbetinin alanı; çakışma olmaması için notunu `BACKLOG.md`'ye ekledim, oradan devam edebilirsin — yoksa özellikle bu sohbette mi yapayım?"* diye sor.

## 2. Kaldığı Yer ve Hafıza Sözleşmesi (`STATE.md` & `BACKLOG.md`)
- **Sohbete Başlarken (Zorunlu):** İşe başlamadan önce `STATE.md`, `BACKLOG.md` ve git deposu varsa `git status` kontrol et. Başka sohbette yarım kalmış değişiklik veya aktif görev varsa kullanıcıyı uyar; kendi sohbet rolün açısından **nerede kalındığını** 1–2 cümleyle söyle.
- **Çalışırken:** Çok adımlı bir işe başlarken `STATE.md` → `## Aktif Görev` içine `AKTIF_GOREV`, `SOHBET_ROLU` ve `- [ ]` adımlarını yaz.
- **İşi Bitirirken ("Bitti" Demeden Önce):** Test/derleme kontrolü yeşil olsun; `STATE.md` (`AKTIF_GOREV: yok`, `## Sohbetler Arası Devir`, `## Son Değişiklikler` en fazla 10 kayıt) ve `BACKLOG.md` güncellensin; git deposu varsa temiz biçimde commit/push yapılsın.
<!-- HQ-KURAL-KITAPCIGI:BITIR -->

## 3. Proje Sabitleri ve Hızlı Komutlar
- **Dizin / Kimlik:** `c:\Users\90536\Desktop\Projeler\HitLine` · Paket: `com.baranimoley.hitline` · HQ Slug: `hitline`
- **Teknoloji:** React 19 + Vite 6 (`src/`), paylaşılan motor (`shared/engine.js`, `shared/fuzzy.js`), sıfır bağımlılıklı Node HTTP+SSE sunucusu (`server/index.js`), Capacitor yapılandırması (`capacitor.config.json`), Render (`render.yaml`).
- **Dil Politikası:** Varsayılan **İngilizce (`EN`)**, kullanıcı değiştirirse **Türkçe (`TR`)** (`src/i18n/index.jsx` → `hitline_lang_v2`).
- **Müzik Kataloğu (4 paket, 1.198 şarkı):** `world-hits.json` (646), `turkish-hits.json` (252), `turkish-rap-oldschool.json` (168), `turkish-rap-newschool.json` (132).
- **Doğrulama Komutları:** `npm run verify:catalog`, `npm run lint`, `npm test`, `npm run build` (Windows PowerShell 5.1'de `&&` kullanma, `;` kullan).
- **Android Derleme:** `npm run android:release` / `npm run android:bump` (`keystore.properties` gerektirir; gizli dosyalar asla git'e konmaz).

<!-- HQ-PROTOKOL:BASLA -->
## 🏢 Genel Müdürlük Protokolü (ZORUNLU — otomatik yazıldı, silme)

Bu proje **Genel Müdürlük** (Projeler Sitesi) portföyünün parçasıdır. Proje kimliği (slug): `hitline`

**Ne zaman?** Web adresi, mağaza linki (Google Play / App Store / AppGallery), APK, uygulama ikonu, ekran görüntüleri veya sürüm değiştiğinde — ve her yeni sürüm derlemesinden sonra.

1. Önce oku: `C:\Users\90536\Desktop\Projeler\Projeler Sitesi\HQ-PROTOKOL.md`
2. Güncel bilgileri Genel Müdürlük'e gönder (siteyi besler; **gizli bilgi gönderme**):
   ```powershell
   node "C:\Users\90536\Desktop\Projeler\Projeler Sitesi\genel-mudurluk\hq.mjs" gonder --slug hitline --surum-ad "1.0.1" --surum-kod 2 --apk "<imzalı release apk yolu>" --web "<https canlı adres>"
   ```
3. **Doğrudan Çoklu Platform Yayını (ZORUNLU ÖZERK AKIŞ):** Bu projenin **Yayınlayıcı** sohbeti Web (Vercel/Render), Google Play, Huawei AppGallery, Apple CI (`deploy-ios.yml`) ve imzalı APK dahil **tüm aktif platformları doğrudan kendisi günceller ve yayınlar** (Genel Müdürlük sohbetinde `onay` yazılması gerekmez). Projenin kendi mağaza betiği yoksa tek adımda:
   ```powershell
   node "C:\Users\90536\Desktop\Projeler\Projeler Sitesi\genel-mudurluk\hq.mjs" yayinla --slug hitline --magaza hepsi --notlar "<sürüm notları>"
   ```
   *(Her yayın sonrası yukarıdaki 2. adımdaki `hq.mjs gonder` ile portföy verisini ve güncel APK'yı göndermek ZORUNLUDUR; Genel Müdürlük portföy sitesi oradan güncellenir.)*
4. **Otomasyon Standardı (PROAKTİF KONTROL):** Kullanıcı tüm uygulama/oyunlarını Web, Google Play, Huawei AppGallery ve Apple App Store'da yayınlamak; ilk kurulumdan sonra bir daha **Android Studio veya Xcode açmadan** tek komutla/CI ile güncellemek istiyor. Bu projede tek komutla imzalı Android AAB+APK derlemesi (`keystore.properties`), GitHub Actions iOS (`deploy-ios.yml`) veya Web otomatik yayını eksikse kullanıcı sormadan **kendin teklif et** ve kur (detay + referanslar: `HQ-PROTOKOL.md` Bölüm 8).
5. **Çift Dil & Global Standart (ZORUNLU):** Yerel istisnalar hariç her uygulama/oyun **tek paket içinde** varsayılan **İngilizce (EN)** + tam **Türkçe (TR)** destekli (i18n + mağaza metinleri EN/TR) hazırlanır; aynı uygulama asla dil için iki ayrı mağaza kaydı olarak yayınlanmaz. Genel Müdürlük'e `--ad-en`, `--aciklama-en`, `--durum-en` alanlarını da gönder (detay: `HQ-PROTOKOL.md` Bölüm 8).
6. **Üç Sohbet Sınırları & Kaldığı Yer (`STATE.md` / `BACKLOG.md` — ZORUNLU):** Kullanıcı bu projede **Geliştirici** (kod/özellik/test — mağaza yayını yapmaz), **Pazarlama** (ASO/büyüme/vitrin metni/video — kaynak koda dokunmaz ve yayın yapmaz) ve **Yayınlayıcı** (sürüm/build/Web/mağaza doğrudan yayını/zorunlu `hq.mjs gonder` — büyük özellik kodlamaz) olmak üzere 3 ayrı sohbet yürütür. Her sohbet başlarken `STATE.md`, `BACKLOG.md` ve varsa `git status` okuyup kaldığı yeri söyler; rol dışındaki istekte sınırını hatırlatır; iş bitiminde `STATE.md` + `BACKLOG.md` günceller (tam kural: `HQ-PROTOKOL.md` Bölüm 9).
7. **Imoley Studio Sosyal Medya (6 Hesap) & Video Standartları (PAZARLAMA):** Tüm tanıtımlar **Imoley Studio** çatısı altında 6 hesapta paylaşılır: **EN** `@imoleystudio` (YouTube/Instagram/TikTok, `imoleystudio@gmail.com`, link `?lang=en`) ve **TR** `@imoleystudiotr` (YouTube/Instagram/TikTok, `imoleystudiotr@gmail.com`, link `?lang=tr`). Her projenin ilk videosu **Roamo** referans videolarıyla aynı **`Vibe Coding Diary · Episode N` / `Vibe Coding Günlüğü · Bölüm N`** formatındadır (9:16, 24–30 sn, EN+TR, filigransız, canlı ekran kayıtlı 3B cihaz + nöral seslendirme + kısık müzik; referans: `Gezgin\pazarlama-ciktilari\roamo-tiktok-*-final.mp4`). **Zorunlu tutundurma kuralları:** İlk 2–3 sn güçlü kanca (yavaş intro yasak), her 2,5–4 sn sahne/vurgu değişimi, sessiz izleyenler için net büyük başlıklar, sonda yorum tetikleyen soru + profil linki CTA (kapalı testteki projelerde "ne eklemeliyim?" fikir toplama + testçi daveti kurgusu; detay: `HQ-PROTOKOL.md` Bölüm 10).
8. Yasaklar: şifre/anahtar/`.env`/`.p8`/`.jks` içeriğini Projeler Sitesi'ne koyma; `genel-mudurluk/` altındaki kayıt dosyalarını elle değiştirme; debug/imzasız veya düşük sürüm kodlu paket yükleme.

Mağaza kimlikleri ve build yolları `C:\Users\90536\Desktop\Projeler\Projeler Sitesi\projeler\hitline\proje.json` içindeki `yayin` bloğundadır; build çıktı yolu değişirse orayı güncelle.
<!-- HQ-PROTOKOL:BITIR -->
