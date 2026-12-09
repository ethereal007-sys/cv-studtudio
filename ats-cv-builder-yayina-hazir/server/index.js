
import express from "express";
import cors from "cors";
import PDFDocument from "pdfkit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const clean = (value, max = 4000) =>
  String(value ?? "").trim().slice(0, max);

const dateRange = (start, end) =>
  [clean(start, 40), clean(end, 40)]
    .filter(Boolean)
    .join(" – ");

// İSTEK SINIRLAMA
const requestCounts = new Map();

const rateLimit = (req, res, next) => {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const limit = requestCounts.get(ip);

  if (!limit || now > limit.resetAt) {
    requestCounts.set(ip, {
      count: 1,
      resetAt: now + 60 * 1000,
    });
    return next();
  }

  if (limit.count >= 20) {
    return res.status(429).json({
      error: "Çok fazla istek gönderdin. Bir dakika sonra tekrar dene.",
    });
  }

  limit.count++;
  next();
};

// ÜCRETSİZ METİN DÜZENLEME
const improveText = (kind, input) => {
  let text = clean(input, 4000);

  text = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!text) return "";

  // Gereksiz tekrar eden boşlukları ve madde işaretlerini düzenle.
  if (kind === "bullet") {
    text = text
      .split("\n")
      .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
      .filter(Boolean)
      .join("\n");
  }

  // İlk harfi büyük yap.
  text = text.charAt(0).toLocaleUpperCase("tr-TR") + text.slice(1);

  // Sonunda noktalama işareti yoksa nokta ekle.
  if (!/[.!?…]$/.test(text)) {
    text += ".";
  }

  return text;
};

// ÜCRETSİZ CV ASİSTANI
const getAssistantReply = (message) => {
  const text = clean(message, 2000).toLocaleLowerCase("tr-TR");

  if (
    text.includes("merhaba") ||
    text.includes("selam") ||
    text.includes("hey")
  ) {
    return "Merhaba! CV Studio ücretsiz asistanına hoş geldin. CV hazırlama, profil özeti, yetenekler, eğitim ve staj başvuruları konusunda yardımcı olabilirim. Hangi konuda destek istiyorsun?";
  }

  if (
    text.includes("profil") ||
    text.includes("hakkımda") ||
    text.includes("özet")
  ) {
    return "CV profil bölümünde kendini kısa ve anlaşılır şekilde tanıtmalısın. Eğitimini, öne çıkan becerilerini ve kariyer hedefini yazabilirsin. Örneğin: “Öğrenmeye açık, düzenli ve takım çalışmasına uyumlu bir öğrenciyim. Kendimi geliştirmek ve mesleki deneyim kazanmak istiyorum.” Bu örneği kendi gerçek özelliklerine göre düzenle.";
  }

  if (
    text.includes("yetenek") ||
    text.includes("beceri")
  ) {
    return "Yetenekler bölümüne gerçekten sahip olduğun becerileri ekle. Örneğin bilgisayar kullanımı, iletişim, takım çalışması, zaman yönetimi, yabancı dil ve teknik program bilgileri. Bilmediğin programları veya sahip olmadığın becerileri yazma.";
  }

  if (
    text.includes("staj") ||
    text.includes("intern")
  ) {
    return "Staj başvurusu için CV'nde okulunu, bölümünü, sınıfını, öğrendiğin konuları ve varsa projelerini belirt. İş deneyimin yoksa sorun değil; okul projeleri, kulüp çalışmaları ve gerçek becerilerin de CV'nde yer alabilir.";
  }

  if (
    text.includes("deneyim") ||
    text.includes("iş tecrübesi")
  ) {
    return "Henüz iş deneyimin yoksa bu bölümü boş bırakabilir veya kaldırabilirsin. Bunun yerine okul projelerini, gönüllü çalışmalarını, kulüp etkinliklerini ve katıldığın eğitimleri ekleyebilirsin. Gerçek olmayan iş deneyimi yazmanı önermem.";
  }

  if (
    text.includes("eğitim") ||
    text.includes("okul")
  ) {
    return "Eğitim bölümünde okulunun adını, bölümünü, eğitim tarihlerini ve devam ettiğin sınıfı belirtebilirsin. Öğrenci CV'sinde güncel eğitim bilgilerini açıkça göstermek önemlidir.";
  }

  if (
    text.includes("ats")
  ) {
    return "ATS, iş başvurularında CV'leri taramak için kullanılan sistemlerin genel adıdır. CV'nde sade başlıklar, okunabilir yazı tipi ve anlaşılır bilgiler kullan. Karmaşık tablolar, gereksiz grafikler ve abartılı tasarımlar bazı sistemlerde sorun çıkarabilir.";
  }

  if (
    text.includes("pdf") ||
    text.includes("indirme")
  ) {
    return "PDF indirmeden önce adını, iletişim bilgilerini, eğitimini ve yeteneklerini kontrol et. Yazım hatalarını düzelt ve PDF'yi açarak sayfa düzeninin düzgün göründüğünden emin ol.";
  }

  if (
    text.includes("ingilizce") ||
    text.includes("dil")
  ) {
    return "Dil bölümünde bildiğin dilleri ve seviyelerini dürüstçe belirt. Örneğin başlangıç, orta veya ileri seviye kullanabilirsin. Seviyeni olduğundan yüksek göstermemelisin.";
  }

  if (
    text.includes("nasıl") ||
    text.includes("yardım")
  ) {
    return "Sana CV hazırlama konusunda yardımcı olabilirim. Profil özeti, eğitim, yetenekler, projeler, sertifikalar ve staj başvuruları hakkında sorular sorabilirsin. İstersen CV'ne eklemek istediğin metni de buraya yazabilirsin.";
  }

  return "Bu konuda sana genel CV önerileri sunabilirim. Daha iyi yardımcı olabilmem için CV'nin hangi bölümüyle ilgili olduğunu biraz daha açık anlatabilirsin. Örneğin profil özeti, yetenekler, eğitim, projeler veya staj başvurusu.";
};

// CV METNİ İYİLEŞTİRME API
app.post("/api/ai/improve", rateLimit, (req, res) => {
  try {
    const kind = clean(req.body?.kind, 40);
    const text = clean(req.body?.text, 4000);

    if (!text) {
      return res.status(400).json({
        error: "İyileştirilecek metin boş olamaz.",
      });
    }

    const result = improveText(kind, text);

    res.json({
      text: result,
    });
  } catch (error) {
    console.error("Metin düzenleme hatası:", error);

    res.status(500).json({
      error: "Metin düzenlenirken bir hata oluştu.",
    });
  }
});

// CV ASİSTANI API
app.post("/api/ai/chat", rateLimit, (req, res) => {
  try {
    const incoming = req.body?.messages;

    if (!Array.isArray(incoming) || incoming.length === 0) {
      return res.status(400).json({
        error: "Mesaj gönderilmedi.",
      });
    }

    const messages = incoming
      .slice(-10)
      .filter(
        (item) =>
          ["user", "assistant"].includes(item?.role) &&
          typeof item?.content === "string" &&
          item.content.trim()
      );

    if (
      messages.length === 0 ||
      messages[messages.length - 1].role !== "user"
    ) {
      return res.status(400).json({
        error: "Geçerli bir kullanıcı mesajı gerekli.",
      });
    }

    const lastMessage = clean(
      messages[messages.length - 1].content,
      2000
    );

    const result = getAssistantReply(lastMessage);

    res.json({
      text: result,
    });
  } catch (error) {
    console.error("CV asistanı hatası:", error);

    res.status(500).json({
      error: "Asistan yanıt verirken bir hata oluştu.",
    });
  }
});

// VARSAYILAN YAZI BOYUTLARI
const defaults = {
  name: 26,
  headline: 15,
  section: 13,
  item: 12,
  body: 10,
  contact: 9,
};

// YAZI BOYUTLARINI GÜVENLİ ARALIKTA TUT
const getFontSizes = (input = {}) => {
  const result = {};

  for (const key of Object.keys(defaults)) {
    const value = Number(input[key] ?? defaults[key]);

    result[key] = Number.isFinite(value)
      ? Math.min(30, Math.max(8, value))
      : defaults[key];
  }

  return result;
};

// PDF OLUŞTURMA
app.post("/api/cv/pdf", (req, res) => {
  try {
    const cv = req.body || {};
    const personal = cv.personal || {};
    const sizes = getFontSizes(cv.fontSizes);

    const fullName = clean(personal.fullName, 120) || "CV";

    const safeFileName =
      fullName.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";

    res.setHeader("Content-Type", "application/pdf");

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="cv-${safeFileName}.pdf"`
    );

    const doc = new PDFDocument({
      size: "A4",
      margins: {
        top: 48,
        bottom: 48,
        left: 56,
        right: 56,
      },
      info: {
        Title: `${fullName} - CV`,
        Author: fullName,
        Subject: "ATS uyumlu özgeçmiş",
      },
    });

    doc.pipe(res);

    const width = 483;

    // TÜRKÇE KARAKTER DESTEKLİ FONTLAR
    doc.registerFont(
      "CV-Regular",
      path.join(__dirname, "fonts", "DejaVuSans.ttf")
    );

    doc.registerFont(
      "CV-Bold",
      path.join(__dirname, "fonts", "DejaVuSans-Bold.ttf")
    );

    // GENEL YAZI FONKSİYONU
    const line = (text, opts = {}) => {
      const value = clean(text);

      if (!value) return;

      const size = sizes[opts.kind || "body"];

      doc
        .font(opts.bold ? "CV-Bold" : "CV-Regular")
        .fontSize(size)
        .fillColor("#20252d")
        .text(value, {
          width,
          lineGap: 2,
        });

      if (opts.gap !== false) {
        doc.moveDown(opts.after ?? 0.25);
      }
    };

    // BÖLÜM BAŞLIKLARI
    const section = (title) => {
      doc.moveDown(0.55);

      doc
        .font("CV-Bold")
        .fontSize(sizes.section)
        .fillColor("#111827")
        .text(clean(title).toLocaleUpperCase("tr-TR"));

      const y = doc.y + 4;

      doc
        .moveTo(56, y)
        .lineTo(539, y)
        .lineWidth(0.7)
        .strokeColor("#9ca3af")
        .stroke();

      doc.moveDown(0.55);
    };

    // KİŞİSEL BİLGİLER
    doc
      .font("CV-Bold")
      .fontSize(sizes.name)
      .fillColor("#111827")
      .text(fullName, { width });

    line(personal.headline, {
      kind: "headline",
    });

    const contact = [
      personal.email,
      personal.phone,
      personal.city,
      personal.linkedin,
      personal.website,
    ]
      .map((x) => clean(x, 180))
      .filter(Boolean)
      .join(" | ");

    line(contact, {
      kind: "contact",
      after: 0.3,
    });

    // ÖĞRENCİ PROFİLİ
    if (cv.mode === "student") {
      const st = cv.student || {};

      const studentLine = [
        st.school,
        st.grade,
        st.department,
        st.expectedGraduation
          ? `Beklenen mezuniyet: ${clean(st.expectedGraduation)}`
          : "",
      ]
        .map((x) => clean(x))
        .filter(Boolean)
        .join(" | ");

      if (studentLine || clean(st.objective)) {
        section("Öğrenci Profili");
        line(studentLine);
        line(st.objective);
      }

      if (clean(personal.summary)) {
        section("Kısa Profil");
        line(personal.summary);
      }
    } else if (clean(personal.summary)) {
      section("Profil");
      line(personal.summary);
    }

    // İŞ DENEYİMİ
    if (
      Array.isArray(cv.experience) &&
      cv.experience.some((x) => x.role || x.company)
    ) {
      section("İş Deneyimi");

      cv.experience.forEach((x) => {
        line(
          clean(x.role) + (x.company ? ` — ${clean(x.company)}` : ""),
          {
            kind: "item",
            bold: true,
            gap: false,
          }
        );

        line(
          [clean(x.location), dateRange(x.start, x.end)]
            .filter(Boolean)
            .join(" | "),
          {
            kind: "contact",
            after: 0.2,
          }
        );

        line(x.description);
      });
    }

    // EĞİTİM
    if (
      Array.isArray(cv.education) &&
      cv.education.some((x) => x.school || x.degree)
    ) {
      section("Eğitim");

      cv.education.forEach((x) => {
        line(
          clean(x.degree) + (x.school ? ` — ${clean(x.school)}` : ""),
          {
            kind: "item",
            bold: true,
            gap: false,
          }
        );

        line(
          [clean(x.location), dateRange(x.start, x.end)]
            .filter(Boolean)
            .join(" | "),
          {
            kind: "contact",
          }
        );
      });
    }

    // PROJELER
    if (
      Array.isArray(cv.projects) &&
      cv.projects.some((x) => x.name || x.description)
    ) {
      section("Projeler");

      cv.projects.forEach((x) => {
        line(x.name, {
          kind: "item",
          bold: true,
          gap: false,
        });

        line(
          [clean(x.role), clean(x.date)]
            .filter(Boolean)
            .join(" | "),
          {
            kind: "contact",
            after: 0.2,
          }
        );

        line(x.description);
      });
    }

    // KULÜP VE ETKİNLİKLER
    if (
      Array.isArray(cv.activities) &&
      cv.activities.some((x) => x.name || x.description)
    ) {
      section("Kulüp ve Etkinlikler");

      cv.activities.forEach((x) => {
        line(x.name, {
          kind: "item",
          bold: true,
          gap: false,
        });

        line(
          [clean(x.role), clean(x.date)]
            .filter(Boolean)
            .join(" | "),
          {
            kind: "contact",
            after: 0.2,
          }
        );

        line(x.description);
      });
    }

    // SERTİFİKALAR
    if (
      Array.isArray(cv.certificates) &&
      cv.certificates.some((x) => x.name)
    ) {
      section("Sertifikalar");

      cv.certificates.forEach((x) => {
        line(
          [clean(x.name), clean(x.issuer), clean(x.date)]
            .filter(Boolean)
            .join(" | "),
          {
            kind: "item",
          }
        );
      });
    }

    // YETENEKLER
    if (Array.isArray(cv.skills) && cv.skills.length) {
      section("Yetenekler");

      line(
        cv.skills
          .map((x) => clean(x, 80))
          .filter(Boolean)
          .join(" • ")
      );
    }

    // DİLLER
    if (
      Array.isArray(cv.languages) &&
      cv.languages.some((x) => x.name)
    ) {
      section("Diller");

      line(
        cv.languages
          .filter((x) => x.name)
          .map(
            (x) =>
              `${clean(x.name)}${x.level ? ` (${clean(x.level)})` : ""}`
          )
          .join(" • ")
      );
    }

    doc.end();
  } catch (error) {
    console.error("PDF oluşturma hatası:", error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "PDF oluşturulurken bir hata oluştu.",
      });
    } else {
      res.end();
    }
  }
});

// API KONTROLÜ
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    ai: true,
    assistant: "free-local",
  });
});

// REACT BUILD
const distPath = path.resolve(__dirname, "../dist");

app.use(express.static(distPath));

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(
    path.join(distPath, "index.html"),
    (err) => {
      if (err) next(err);
    }
  );
});

// SUNUCU
const port = process.env.PORT || 3001;

app.listen(port, () => {
  console.log(`CV Studio API hazır: http://localhost:${port}`);
});
