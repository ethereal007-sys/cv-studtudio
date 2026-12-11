# CV Studio'yu internete yayınlama (Render + GitHub)

Bu sürüm, React arayüzünü ve PDF API'sini tek bir Node.js servisi olarak çalıştıracak şekilde ayarlanmıştır.

## 1. ZIP'i bilgisayarda aç
`ats-cv-builder.zip` dosyasını indirip bir klasöre çıkart.

## 2. GitHub'a yükle
1. https://github.com adresinde hesap aç veya giriş yap.
2. Sağ üstte **+ → New repository** seç.
3. Repository name: `cv-studio`
4. Public seçip **Create repository** düğmesine bas.
5. **uploading an existing file** bağlantısını seç.
6. ZIP'i açtığın klasörün içindeki tüm dosya ve klasörleri sürükleyip yükle. ZIP dosyasının kendisini yükleme.
7. **Commit changes** ile kaydet.

## 3. Render'da yayınla
1. https://render.com adresine gir.
2. GitHub ile kayıt ol / giriş yap ve erişim izni ver.
3. Dashboard → **New +** → **Blueprint** seç.
4. GitHub'daki `cv-studio` deposunu bağla.
5. Render, kökteki `render.yaml` dosyasını bulup servisi tanımlar. **Apply** ile başlat.
6. İlk dağıtım tamamlanınca Render sana `https://cv-studio-....onrender.com` biçiminde bir adres verir.

## 4. Test et
- Verilen site adresini telefonda ve bilgisayarda aç.
- CV alanlarını doldur.
- **PDF indir** düğmesine bas.
- İstersen ana ekrana ekle: iPhone Safari'de Paylaş → Ana Ekrana Ekle.

## Önemli
- İlk yükleme birkaç dakika sürebilir.
- Render ücretsiz hizmetinde uzun süre kullanılmadığında servis uykuya geçebilir; ilk açılışta bekleme olabilir.
- GitHub deposunu herkese açık yaparsan kaynak kodun herkesçe görülebilir; CV kullanıcılarının girdiği bilgiler bu projede veritabanına kaydedilmez.
- Yayına almadan önce kişisel veri / gizlilik metni, kalıcı kayıt ve hesap sistemi eklenmelidir. ATS uyumluluğu farklı sistemlerde değişebilir; mutlak garanti değildir.
- PDF çıktısında Türkçe karakterler için DejaVu Sans fontları projeye gömülüdür.
