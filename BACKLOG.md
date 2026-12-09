# Yapılacaklar (BACKLOG) — HitLine

Öncelik: **P0** acil/kırık · **P1** önemli · **P2** iyileştirme · Rol etiketi: `[Geliştirme]` `[Pazarlama]` `[Yayınlama]`.
Biten maddeyi `[x]` yapıp `STATE.md` → Son Değişiklikler'e taşı, sonra buradan sil.

## P0
- Şu an açık P0 görev yok.

## P1
- [ ] `[Pazarlama]` **Imoley Studio İlk Tanıtım Videosu (EN + TR):** 6 resmi hesap (`@imoleystudio` EN / `@imoleystudiotr` TR — YouTube, Instagram, TikTok) için Roamo (`Gezgin\pazarlama-ciktilari\roamo-tiktok-*-final.mp4`) ile aynı **`Vibe Coding Diary · Episode N` / `Vibe Coding Günlüğü · Bölüm N`** formatında (9:16 dikey, 24–30 sn, koyu grid + canlı ekran kayıtlı 3B cihaz + nöral seslendirme + kısık müzik, filigransız) ilk tanıtım videolarını `.gitignore`lu `pazarlama-ciktilari/` klasörüne üret (`HQ-PROTOKOL.md` Bölüm 10).
- [ ] `[Pazarlama]` EN (varsayılan) + TR mağaza vitrin metinlerini (`store-metadata.json`), ASO anahtar kelimelerini, telif/30 sn önizleme uyumlu açıklamaları ve 4 paketli (Dünya Hitleri, Türkçe Hit'ler, Türkçe Rap Old/New School) tanıtım + ekran görüntüsü metinlerini hazırla; Genel Müdürlük için güncel `--aciklama` / `--aciklama-en` önerisini oluştur.
- [ ] `[Yayınlama]` `HitLine` klasöründe Git + GitHub deposunu başlat (`git init`, `keystore.properties` ve gizlilerin `.gitignore`'da kaldığını doğrula), ardından Render'a (`render.yaml`) bağlayıp canlı Web URL'sini al.
- [ ] `[Yayınlama]` Capacitor ile `android/` ve `ios/` platformlarını oluştur (`npx cap add android`, `npx cap add ios`), Android release keystore + `keystore.properties` kur, `npm run android:release` ile imzalı `.aab` + `.apk` derle.
- [ ] `[Yayınlama]` Uygulama ikonu/ekran görüntüleri, canlı Web URL'si ve imzalı APK'yı `hq.mjs gonder --slug hitline ...` ile Genel Müdürlük'e gönder (yeni mağaza paketiyse ilk mağaza kurulum adımlarını kullanıcıya tık-tık tarif et).

## P2
- [ ] `[Geliştirme]` Capacitor native Android/iOS ses çalma, geri tuşu ve güvenli alan (`safe-area`) davranışını gerçek cihaz/emülatörde test edip cilala.
- [ ] `[Geliştirme]` İsteğe bağlı yeni paketler ekle (ör. `Electronic & Club`, `Türkçe Arabesk & Yeşilçam`).
