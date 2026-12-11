# CV Studio — ATS Uyumlu CV Oluşturucu

React + Vite arayüzü ve Express + PDFKit API'si ile hazırlanmış full-stack uygulama.

## Özellikler
- Öğrenci CV'si ve genel CV arasında geçiş
- Öğrenci profili: okul, sınıf, alan/bölüm, beklenen mezuniyet ve kariyer hedefi
- Projeler, kulüp/etkinlikler ve sertifikalar
- İsteğe bağlı staj ve iş deneyimi
- Genel CV için deneyim, eğitim, yetenek ve dil alanları
- Canlı önizleme ve metin tabanlı PDF indirme
- Türkçe karakterleri destekleyen gömülü DejaVu Sans fontları
- Tek sütunlu, standart başlıklı ATS dostu çıktı

## Kurulum
- Node.js 18 veya üzeri

```bash
npm install
npm run dev
```

Arayüz: http://localhost:5173  
API: http://localhost:3001/api/health

## PDF API
`POST /api/cv/pdf` isteği CV verisini alır ve metin tabanlı A4 PDF üretir. İstek gövdesindeki `mode` alanı `student` veya `general` olabilir.

## Not
ATS yazılımları farklı biçimlerde çalışabilir; hiçbir şablon tüm ATS sistemleri için mutlak garanti vermez. Gerçek kullanıcı hesapları ve kalıcı kayıt için kimlik doğrulama ve veritabanı eklenmelidir.
