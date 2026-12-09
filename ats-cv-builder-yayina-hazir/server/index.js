
import express from "express";
import cors from "cors";
import PDFDocument from "pdfkit";
import Anthropic from "@anthropic-ai/sdk";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

// CLAUDE AI BAĞLANTISI
const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    })
  : null;

const AI_MODEL =
  process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";

const clean = (value, max = 4000) =>
  String(value ?? "").trim().slice(0, max);

const dateRange = (start, end) =>
  [clean(start, 40), clean(end, 40)]
    .filter(Boolean)
    .join(" – ");

// API kullanımını sınırla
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

  if (limit.count >= 10) {
    return res.status(429).json({
      error: "Çok fazla istek gönderdin. Bir dakika sonra tekrar dene.",
    });
  }

  limit.count++;
  next();
};

// Claude API kontrolü
const checkAI = (req, res, next) => {
  if (!anthropic) {
    return res.status(503).json({
      error: "AI servisi henüz yapılandırılmadı.",
    });
  }

  next();
};

// Claude'dan metin al
const askClaude = async ({
  system,
  messages,
  maxTokens = 1000,
}) => {
  const response = await anthropic.messages.create({
    model: AI_MODEL,
    max_tokens: maxTokens,
    system,
    messages,
  });

  return response.content
    .filter((item) => item.type === "text")
    .map((item) => item.text)
    .join("\n")
    .trim();
};

// AI İLE CV METNİ İYİLEŞTİRME
app.post(
  "/api/ai/improve",
  rateLimit,
  checkAI,
  async (req, res) => {
    try {
      const kind = clean(req.body?.kind, 40);
      const text = clean(req.body?.text, 4000);

      if (!text) {
        return res.status(400).json({
          error: "İyileştirilecek metin boş olamaz.",
        });
      }

      const instructions = {
        summary:
          "Bu metin bir CV profil veya kişisel özet bölümüdür. Profesyonel, anlaşılır ve akıcı hale getir. Kişinin vermediği bilgileri ekleme.",

        bullet:
          "Bu metni CV'de kullanılabilecek profesyonel bir açıklamaya dönüştür. Gereksiz kelimeleri çıkar, anlaşılır ve etkili yaz. Gerçek olmayan görev, deneyim veya başarı ekleme.",
      };

      const instruction =
        instructions[kind] || instructions.summary;

      const result = await askClaude({
        system: `
Sen profesyonel bir CV hazırlama asistanısın.
Türkçe yaz.
Verilen bilgileri değiştirme veya uydurma.
Kişinin sahip olmadığını söylediği deneyim, eğitim,
sertifika, beceri veya başarıları ekleme.
Yalnızca düzenlenmiş metni döndür.
Açıklama veya başlık ekleme.
        `,
        messages: [
          {
            role: "user",
            content: `
İstek: ${instruction}

Düzenlenecek metin:
${text}
            `,
          },
        ],
        maxTokens: 800,
      });

      if (!result) {
        return res.status(500).json({
          error: "AI boş bir yanıt verdi.",
        });
      }

      res.json({
        text: result,
      });
    } catch (error) {
      console.error("CV AI hatası:", error);

      res.status(500).json({
        error: "Metin iyileştirilirken bir hata oluştu.",
      });
    }
  }
);

// AI SOHBET
app.post(
  "/api/ai/chat",
  rateLimit,
  checkAI,
  async (req, res) => {
    try {
      const incoming = req.body?.messages;

      if (!Array.isArray(incoming) || incoming.length === 0) {
        return res.status(400).json({
          error: "Mesaj gönderilmedi.",
        });
      }

      // Son 10 mesajı kullan
      const messages = incoming
        .slice(-10)
        .filter(
          (item) =>
            ["user", "assistant"].includes(item?.role) &&
            typeof item?.content === "string" &&
            item.content.trim()
        )
        .map((item) => ({
          role: item.role,
          content: clean(item.content, 2000),
        }));

      if (
        messages.length === 0 ||
        messages[messages.length - 1].role !== "user"
      ) {
        return res.status(400).json({
          error: "Geçerli bir kullanıcı mesajı gerekli.",
        });
      }

      const result = await askClaude({
        system: `
Sen CV Studio adlı özgeçmiş hazırlama uygulamasının
Türkçe yapay zekâ asistanısın.

Görevlerin:
- CV hazırlama konusunda yardımcı olmak.
- Eğitim, beceri ve deneyim bölümlerini açıklamak.
- İş ve staj başvuruları için öneriler vermek.
- CV metinlerini daha anlaşılır hale getirmek.
- Kullanıcıya açık, nazik ve doğru cevaplar vermek.

Kurallar:
- Kullanıcının vermediği bilgileri uydurma.
- Sahte deneyim veya sertifika önermeme.
- Gereksiz uzun cevaplar verme.
- Kullanıcının gerçek bilgilerini koru.
- Bilmediğin bir konuda kesin konuşma.
        `,
        messages,
        maxTokens: 1200,
      });

      res.json({
        text: result,
      });
    } catch (error) {
      console.error("AI sohbet hatası:", error);

      res.status(500).json({
        error: "AI sohbet sırasında bir hata oluştu.",
      });
    }
  }
);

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
    ai: Boolean(anthropic),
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
  console.log(`API hazır: http://localhost:${port}`);
});
