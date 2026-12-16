# Yapılacaklar (BACKLOG) — HitLine

Öncelik: **P0** acil/kırık · **P1** önemli · **P2** iyileştirme · Rol etiketi: `[Geliştirme]` `[Pazarlama]` `[Yayınlama]`.
Biten maddeyi `[x]` yapıp `STATE.md` → Son Değişiklikler'e taşı, sonra buradan sil.

## P0
- Şu an açık P0 görev yok.

## P1
- [ ] `[Pazarlama]` **Imoley Studio İlk Tanıtım Videosu (EN + TR):** 6 resmi hesap (`@imoleystudio` EN / `@imoleystudiotr` TR — YouTube, Instagram, TikTok) için Roamo (`Gezgin\pazarlama-ciktilari\roamo-tiktok-*-final.mp4`) ile aynı **`Vibe Coding Diary · Episode N` / `Vibe Coding Günlüğü · Bölüm N`** formatında (9:16 dikey, 24–30 sn, koyu grid + canlı ekran kayıtlı 3B cihaz + nöral seslendirme + kısık müzik, filigransız) ilk tanıtım videolarını `.gitignore`lu `pazarlama-ciktilari/` klasörüne üret (`HQ-PROTOKOL.md` Bölüm 10).
- [ ] `[Pazarlama]` EN (varsayılan) + TR mağaza vitrin metinlerini (`store-metadata.json`), ASO anahtar kelimelerini, telif/30 sn önizleme uyumlu açıklamaları ve 4 paketli (Dünya Hitleri, Türkçe Hit'ler, Türkçe Rap Old/New School) tanıtım + ekran görüntüsü metinlerini hazırla; Genel Müdürlük için güncel `--aciklama` / `--aciklama-en` önerisini oluştur.
- [ ] `[Yayınlama]` Capacitor `ios/` platformunu ekle (`npx cap add ios`) ve GitHub Actions `deploy-ios.yml` Secrets kurulumunu tamamla.
- [ ] `[Yayınlama]` Mağaza ekran görüntülerini `hq.mjs gonder --slug hitline --ekran ...` ile Genel Müdürlük'e gönder ve Google Play / Huawei AppGallery / App Store ilk mağaza kayıtlarını aç.

## P2
- [ ] `[Geliştirme]` Yayınlayıcı `android/` + `ios/` derlemesini oluşturduktan sonra gerçek cihaz/emülatörde native ses, geri tuşu ve güvenli alan (`safe-area`) son doğrulamasını yap (kod tarafı tamamlandı).
