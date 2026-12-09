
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
  [clean(start, 40), clean(end, 40)].filter(Boolean).join(" – ");

app.post("/api/cv/pdf", (req, res) => {
  try {
    const cv = req.body || {};
    const personal = cv.personal || {};

    const fullName = clean(personal.fullName, 120) || "CV";

    // Önizlemedeki yazı boyutu ayarını PDF'ye uygula.
    const requestedScale = Number(cv.fontScale ?? 1);
    const fontScale = Number.isFinite(requestedScale)
      ? Math.min(1.4, Math.max(0.8, requestedScale))
      : 1;

    const scaled = (size) => Math.round(size * fontScale * 10) / 10;

    const safeFileName =
      fullName
        .toLowerCase()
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

    doc.registerFont(
      "CV-Regular",
      path.join(__dirname, "fonts", "DejaVuSans.ttf")
    );

    doc.registerFont(
      "CV-Bold",
      path.join(__dirname, "fonts", "DejaVuSans-Bold.ttf")
    );

    const line = (text, opts = {}) => {
      const value = clean(text);

      if (!value) return;

      doc
        .font(opts.bold ? "CV-Bold" : "CV-Regular")
        .fontSize(scaled(opts.size || 10))
        .fillColor("#20252d")
        .text(value, {
          width,
          lineGap: 2,
        });

      if (opts.gap !== false) {
        doc.moveDown(opts.after ?? 0.25);
      }
    };

    const section = (title) => {
      doc.moveDown(0.55);

      doc
        .font("CV-Bold")
        .fontSize(scaled(11))
        .fillColor("#111827")
        .text(title.toLocaleUpperCase("tr-TR"));

      const y = doc.y + 4;

      doc
        .moveTo(56, y)
        .lineTo(539, y)
        .lineWidth(0.7)
        .strokeColor("#9ca3af")
        .stroke();

      doc.moveDown(0.55);
    };

    // Kişisel bilgiler
    doc
      .font("CV-Bold")
      .fontSize(scaled(21))
      .fillColor("#111827")
      .text(fullName, { width });

    const headline = clean(personal.headline, 160);

    if (headline) {
      line(headline, { size: 11 });
    }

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

    if (contact) {
      line(contact, { size: 9, after: 0.3 });
    }

    // Öğrenci profili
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

        line(studentLine, { size: 9 });
        line(st.objective, { size: 9 });
      }

      if (clean(personal.summary)) {
        section("Kısa Profil");
        line(personal.summary);
      }
    } else if (clean(personal.summary)) {
      section("Profil");
      line(personal.summary);
    }

    // İş deneyimi
    if (
      Array.isArray(cv.experience) &&
      cv.experience.some((x) => x.role || x.company)
    ) {
      section("İş Deneyimi");

      cv.experience.forEach((x) => {
        line(
          clean(x.role) + (x.company ? ` — ${clean(x.company)}` : ""),
          { bold: true, size: 10, gap: false }
        );

        line(
          [clean(x.location), dateRange(x.start, x.end)]
            .filter(Boolean)
            .join(" | "),
          { size: 9, after: 0.2 }
        );

        line(x.description, { size: 9 });
      });
    }

    // Eğitim
    if (
      Array.isArray(cv.education) &&
      cv.education.some((x) => x.school || x.degree)
    ) {
      section("Eğitim");

      cv.education.forEach((x) => {
        line(
          clean(x.degree) + (x.school ? ` — ${clean(x.school)}` : ""),
          { bold: true, size: 10, gap: false }
        );

        line(
          [clean(x.location), dateRange(x.start, x.end)]
            .filter(Boolean)
            .join(" | "),
          { size: 9 }
        );
      });
    }

    // Projeler
    if (
      Array.isArray(cv.projects) &&
      cv.projects.some((x) => x.name || x.description)
    ) {
      section("Projeler");

      cv.projects.forEach((x) => {
        line(x.name, { bold: true, size: 10, gap: false });

        line(
          [clean(x.role), clean(x.date)].filter(Boolean).join(" | "),
          { size: 9, after: 0.2 }
        );

        line(x.description, { size: 9 });
      });
    }

    // Kulüp ve etkinlikler
    if (
      Array.isArray(cv.activities) &&
      cv.activities.some((x) => x.name || x.description)
    ) {
      section("Kulüp ve Etkinlikler");

      cv.activities.forEach((x) => {
        line(x.name, { bold: true, size: 10, gap: false });

        line(
          [clean(x.role), clean(x.date)].filter(Boolean).join(" | "),
          { size: 9, after: 0.2 }
        );

        line(x.description, { size: 9 });
      });
    }

    // Sertifikalar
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
          { size: 9 }
        );
      });
    }

    // Yetenekler
    if (Array.isArray(cv.skills) && cv.skills.length) {
      section("Yetenekler");

      line(
        cv.skills.map((x) => clean(x, 80)).filter(Boolean).join(" • "),
        { size: 9 }
      );
    }

    // Diller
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
          .join(" • "),
        { size: 9 }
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

// API kontrolü
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// React üretim dosyaları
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

const port = process.env.PORT || 3001;

app.listen(port, () => {
  console.log(`API hazır: http://localhost:${port}`);
});

