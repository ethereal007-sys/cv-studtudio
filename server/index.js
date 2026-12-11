import "dotenv/config";
import express from "express";
import cors from "cors";
import PDFDocument from "pdfkit";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
} from "docx";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const ENCRYPTION_KEY = process.env.ACCESS_CODE_ENCRYPTION_KEY;

if (!ENCRYPTION_KEY || !/^[a-f0-9]{64}$/i.test(ENCRYPTION_KEY)) {
  throw new Error("ACCESS_CODE_ENCRYPTION_KEY eksik veya geçersiz.");
}

function encryptAccessCode(code) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    Buffer.from(ENCRYPTION_KEY, "hex"),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(code, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return [
    iv.toString("hex"),
    tag.toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

function decryptAccessCode(value) {
  const [ivHex, tagHex, encryptedHex] = value.split(":");

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    Buffer.from(ENCRYPTION_KEY, "hex"),
    Buffer.from(ivHex, "hex")
  );

  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}
app.set("trust proxy", 1);
app.use(cors());
app.use(express.json({ limit: "8mb" }));

const clean = (value, max = 4000) =>
  String(value ?? "").trim().slice(0, max);

const dateRange = (start, end) =>
  [clean(start, 40), clean(end, 40)].filter(Boolean).join(" – ");

// --------------------------------------------------
// İSTEK SINIRLAMA
// --------------------------------------------------

const requestCounts = new Map();

const rateLimit = (req, res, next) => {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const limit = requestCounts.get(ip);

  if (!limit || now > limit.resetAt) {
    requestCounts.set(ip, { count: 1, resetAt: now + 60000 });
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

// --------------------------------------------------
// SUPABASE
// --------------------------------------------------

const SUPABASE_URL = clean(process.env.SUPABASE_URL, 300).replace(/\/+$/, "");
const SUPABASE_KEY = clean(process.env.SUPABASE_SERVICE_ROLE_KEY, 500);
const hasSupabaseConfig = Boolean(SUPABASE_URL && SUPABASE_KEY);

async function supabaseRequest(endpoint, options = {}) {
  if (!hasSupabaseConfig) {
    throw new Error("Supabase ortam değişkenleri eksik.");
  }

  const response = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
    method: options.method || "GET",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: options.prefer || "return=representation",
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const responseText = await response.text();
  let data = [];

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error("Supabase geçersiz yanıt döndürdü.");
    }
  }

  if (!response.ok) {
    console.error("Supabase hata kodu:", response.status);
    throw new Error("Veritabanı işlemi başarısız.");
  }

  return data;
}

const sha256 = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

const makeAccessCode = () =>
  crypto.randomBytes(6).toString("hex").toUpperCase();

// --------------------------------------------------
// TARAYICI ÇEREZİ
// --------------------------------------------------

const COOKIE_NAME = "cv_device";

const getCookie = (req, name) => {
  const cookieHeader = req.headers.cookie || "";

  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator === -1) continue;

    const key = cookie.slice(0, separator).trim();
    const value = cookie.slice(separator + 1).trim();

    if (key === name) {
      try {
        return decodeURIComponent(value);
      } catch {
        return "";
      }
    }
  }

  return "";
};

const setDeviceCookie = (res, token) => {
  const secure = process.env.NODE_ENV === "production";

  const cookie = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "SameSite=Strict",
    "Path=/",
    "Max-Age=31536000",
    secure ? "Secure" : "",
  ].filter(Boolean).join("; ");

  res.setHeader("Set-Cookie", cookie);
};

const getDeviceToken = (req, res) => {
  let token = getCookie(req, COOKIE_NAME);

  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    token = crypto.randomBytes(32).toString("hex");
    setDeviceCookie(res, token);
  }

  return token;
};

// --------------------------------------------------
// ERİŞİM KODU
// --------------------------------------------------

async function findCodeByHash(codeHash) {
  const query = new URLSearchParams({
    select: "id,code_hash,device_hash,is_active,activated_at",
    code_hash: `eq.${codeHash}`,
    limit: "1",
  });

  const rows = await supabaseRequest(`access_codes?${query.toString()}`);
  return rows[0] || null;
}

async function findCodeByDevice(deviceHash) {
  const query = new URLSearchParams({
    select: "id,is_active,activated_at",
    device_hash: `eq.${deviceHash}`,
    is_active: "eq.true",
    limit: "1",
  });

  const rows = await supabaseRequest(`access_codes?${query.toString()}`);
  return rows[0] || null;
}

async function requireAccess(req, res, next) {
  try {
    if (!hasSupabaseConfig) {
      return res.status(503).json({
        error: "Erişim sistemi kullanılamıyor.",
      });
    }

    const token = getCookie(req, COOKIE_NAME);

    if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(401).json({
        error: "Devam etmek için erişim koduyla giriş yap.",
      });
    }

    const access = await findCodeByDevice(sha256(token));

    if (!access) {
      return res.status(403).json({
        error: "Erişimin yok veya kodun iptal edilmiş.",
      });
    }

    next();
  } catch (error) {
    console.error("Yetki kontrolü:", error.message);
    res.status(503).json({
      error: "Erişim kontrolü yapılamadı.",
    });
  }
}

// --------------------------------------------------
// GİRİŞ DURUMU
// --------------------------------------------------

app.get("/api/access/status", async (req, res) => {
  try {
    const token = getDeviceToken(req, res);

    if (!hasSupabaseConfig) {
      return res.status(503).json({
        authorized: false,
        error: "Erişim sistemi henüz yapılandırılmadı.",
      });
    }

    const access = await findCodeByDevice(sha256(token));

    res.json({ authorized: Boolean(access) });
  } catch (error) {
    console.error("Erişim kontrolü:", error.message);
    res.status(503).json({
      authorized: false,
      error: "Erişim kontrolü şu anda yapılamıyor.",
    });
  }
});

// --------------------------------------------------
// ERİŞİM KODUYLA GİRİŞ
// --------------------------------------------------

app.post("/api/access/login", rateLimit, async (req, res) => {
  try {
    if (!hasSupabaseConfig) {
      return res.status(503).json({
        error: "Erişim sistemi henüz yapılandırılmadı.",
      });
    }

    const code = clean(req.body?.code, 40)
      .replace(/\s/g, "")
      .toUpperCase();

    if (!/^[A-F0-9]{12}$/.test(code)) {
      return res.status(400).json({
        error: "Geçerli bir erişim kodu gir.",
      });
    }

    const token = getDeviceToken(req, res);
    const deviceHash = sha256(token);
    const codeHash = sha256(code);
    const record = await findCodeByHash(codeHash);

    if (!record || !record.is_active) {
      return res.status(403).json({
        error: "Kod geçersiz veya kullanım dışı.",
      });
    }

    if (!record.device_hash) {
      const query = new URLSearchParams({
        id: `eq.${record.id}`,
        device_hash: "is.null",
        is_active: "eq.true",
      });

      await supabaseRequest(`access_codes?${query.toString()}`, {
        method: "PATCH",
        body: {
          device_hash: deviceHash,
          activated_at: new Date().toISOString(),
        },
      });
    }

    const updatedRecord = await findCodeByHash(codeHash);

    if (
      !updatedRecord ||
      !updatedRecord.is_active ||
      updatedRecord.device_hash !== deviceHash
    ) {
      return res.status(403).json({
        error: "Bu kod başka bir tarayıcıya bağlı.",
      });
    }

    res.json({ success: true, message: "Giriş başarılı." });
  } catch (error) {
    console.error("Giriş hatası:", error.message);
    res.status(500).json({
      error: "Giriş sırasında bir hata oluştu.",
    });
  }
});

// --------------------------------------------------
// YÖNETİCİ DOĞRULAMA
// --------------------------------------------------

const safePasswordCompare = (provided, expected) => {
  const a = Buffer.from(String(provided || ""));
  const b = Buffer.from(String(expected || ""));

  if (!a.length || !b.length || a.length !== b.length) {
    return false;
  }

  return crypto.timingSafeEqual(a, b);
};

const requireAdmin = (req, res, next) => {
  const expected = process.env.ACCESS_ADMIN_PASSWORD;
  const provided = req.headers["x-admin-password"];

  if (!expected) {
    return res.status(503).json({
      error: "Yönetici şifresi sunucuda ayarlanmamış.",
    });
  }

  if (!safePasswordCompare(provided, expected)) {
    return res.status(401).json({
      error: "Yönetici şifresi yanlış.",
    });
  }

  next();
};

// --------------------------------------------------
// ERİŞİM KODLARI OLUŞTUR
// --------------------------------------------------

app.post("/api/admin/codes/generate", rateLimit, requireAdmin, async (_req, res) => {
  try {
    const generatedCodes = [];
    const records = [];

    for (let i = 0; i < 50; i++) {
      const code = makeAccessCode();
      generatedCodes.push(code);

      records.push({
  code_hash: sha256(code),
  encrypted_code: encryptAccessCode(code),
  device_hash: null,
  is_active: true,
  });
    }
console.log("Şifreli kayıt kontrolü:", Boolean(records[0]?.encrypted_code));
    await supabaseRequest("access_codes", {
      method: "POST",
      body: records,
    });

    res.json({
      success: true,
      count: generatedCodes.length,
      codes: generatedCodes,
      warning: "Kodları şimdi güvenli bir yere kaydet. Daha sonra açık hâlleri tekrar gösterilemez.",
    });
  } catch (error) {
    console.error("Kod oluşturma:", error.message);
    res.status(500).json({
      error: "Kodlar oluşturulamadı. Tekrar deneyebilirsin.",
    });
  }
});

 // --------------------------------------------------
// KODLARI LİSTELE
// --------------------------------------------------

app.get("/api/admin/codes", rateLimit, requireAdmin, async (_req, res) => {
  try {
    const query = new URLSearchParams({
      select: "id,is_active,created_at,activated_at,device_hash,encrypted_code",
      order: "created_at.desc",
    });

    const rows = await supabaseRequest(`access_codes?${query.toString()}`);

    res.json({
      codes: rows.map((row) => ({
        id: row.id,
        code: row.encrypted_code
          ? decryptAccessCode(row.encrypted_code)
          : null,
        is_active: row.is_active,
        created_at: row.created_at,
        activated_at: row.activated_at,
        is_bound: Boolean(row.device_hash),
      })),
    });
  } catch (error) {
    console.error("Kod listeleme:", error.message);
    res.status(500).json({ error: "Kodlar listelenemedi." });
  }
});

// --------------------------------------------------
// KOD İPTAL ET
// --------------------------------------------------

app.post("/api/admin/codes/:id/revoke", rateLimit, requireAdmin, async (req, res) => {
  try {
    const id = clean(req.params.id, 60);

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: "Geçersiz kod kimliği." });
    }

    const query = new URLSearchParams({ id: `eq.${id}` });

    await supabaseRequest(`access_codes?${query.toString()}`, {
      method: "PATCH",
      body: { is_active: false },
    });

    res.json({ success: true, message: "Kod iptal edildi." });
  } catch (error) {
    console.error("Kod iptali:", error.message);
    res.status(500).json({ error: "Kod iptal edilemedi." });
  }
});

// --------------------------------------------------
// TARAYICI BAĞLANTISINI SIFIRLA
// --------------------------------------------------

app.post("/api/admin/codes/:id/reset", rateLimit, requireAdmin, async (req, res) => {
  try {
    const id = clean(req.params.id, 60);

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: "Geçersiz kod kimliği." });
    }

    const query = new URLSearchParams({ id: `eq.${id}` });

    await supabaseRequest(`access_codes?${query.toString()}`, {
      method: "PATCH",
      body: {
        device_hash: null,
        activated_at: null,
      },
    });

    res.json({
      success: true,
      message: "Tarayıcı bağlantısı sıfırlandı.",
    });
  } catch (error) {
    console.error("Bağlantı sıfırlama:", error.message);
    res.status(500).json({ error: "Bağlantı sıfırlanamadı." });
  }
});

// --------------------------------------------------
// GERİ BİLDİRİM
// --------------------------------------------------

app.post("/api/feedback", rateLimit, requireAccess, async (req, res) => {
  try {
    const allowedCategories = [
      "Hata bildirimi",
      "Öneri",
      "Şikâyet",
      "Diğer",
    ];

    const category = clean(req.body?.category || "Hata bildirimi", 40);
    const message = clean(req.body?.message, 3000);
    const contact = clean(req.body?.contact, 200);

    if (!allowedCategories.includes(category)) {
      return res.status(400).json({
        error: "Geçersiz geri bildirim kategorisi.",
      });
    }

    if (message.length < 5) {
      return res.status(400).json({
        error: "Lütfen en az 5 karakterlik bir mesaj yaz.",
      });
    }

    const rows = await supabaseRequest("feedback", {
      method: "POST",
      body: [{
        category,
        message,
        contact: contact || null,
        status: "Yeni",
      }],
    });

    res.status(201).json({
      success: true,
      message: "Geri bildirimin başarıyla gönderildi.",
      id: rows?.[0]?.id || null,
    });
  } catch (error) {
    console.error("Geri bildirim hatası:", error.message);
    res.status(500).json({
      error: "Geri bildirim gönderilemedi. Daha sonra tekrar dene.",
    });
  }
});

app.get("/api/admin/feedback", rateLimit, requireAdmin, async (_req, res) => {
  try {
    const query = new URLSearchParams({
      select: "id,category,message,contact,status,created_at",
      order: "created_at.desc",
    });

    const feedback = await supabaseRequest(`feedback?${query.toString()}`);
    res.json({ feedback });
  } catch (error) {
    console.error("Geri bildirim listeleme:", error.message);
    res.status(500).json({ error: "Geri bildirimler yüklenemedi." });
  }
});

app.patch("/api/admin/feedback/:id", rateLimit, requireAdmin, async (req, res) => {
  try {
    const id = clean(req.params.id, 60);
    const status = clean(req.body?.status, 30);

    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return res.status(400).json({ error: "Geçersiz geri bildirim kimliği." });
    }

    if (!["Yeni", "Okundu", "Çözüldü"].includes(status)) {
      return res.status(400).json({ error: "Geçersiz geri bildirim durumu." });
    }

    const query = new URLSearchParams({ id: `eq.${id}` });

    await supabaseRequest(`feedback?${query.toString()}`, {
      method: "PATCH",
      body: { status },
    });

    res.json({
      success: true,
      message: "Geri bildirim durumu güncellendi.",
    });
  } catch (error) {
    console.error("Geri bildirim güncelleme:", error.message);
    res.status(500).json({ error: "Durum güncellenemedi." });
  }
});

// --------------------------------------------------
// METİN DÜZENLEME
// --------------------------------------------------

const improveText = (kind, input) => {
  let text = clean(input, 4000);

  text = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!text) return "";

  if (kind === "bullet") {
    text = text
      .split("\n")
      .map((line) => line.replace(/^\s*[-•*]\s*/, "").trim())
      .filter(Boolean)
      .join("\n");
  }

  text = text.charAt(0).toLocaleUpperCase("tr-TR") + text.slice(1);

  if (!/[.!?…]$/.test(text)) text += ".";

  return text;
};

// --------------------------------------------------
// CV ASİSTANI
// --------------------------------------------------

const getAssistantReply = (message) => {
  const text = clean(message, 2000).toLocaleLowerCase("tr-TR");

  if (["merhaba", "selam", "hey"].some((word) => text.includes(word))) {
    return "Merhaba! CV Studio ücretsiz asistanına hoş geldin. CV hazırlama, profil özeti, yetenekler, eğitim ve staj başvuruları konusunda yardımcı olabilirim. Hangi konuda destek istiyorsun?";
  }

  if (["profil", "hakkımda", "özet"].some((word) => text.includes(word))) {
    return "CV profil bölümünde kendini kısa ve anlaşılır şekilde tanıtmalısın. Eğitimini, öne çıkan becerilerini ve kariyer hedefini yazabilirsin. Örneğin: “Öğrenmeye açık, düzenli ve takım çalışmasına uyumlu bir öğrenciyim. Kendimi geliştirmek ve mesleki deneyim kazanmak istiyorum.” Bu örneği kendi gerçek özelliklerine göre düzenle.";
  }

  if (text.includes("yetenek") || text.includes("beceri")) {
    return "Yetenekler bölümüne gerçekten sahip olduğun becerileri ekle. Örneğin bilgisayar kullanımı, iletişim, takım çalışması, zaman yönetimi, yabancı dil ve teknik program bilgileri. Bilmediğin programları veya sahip olmadığın becerileri yazma.";
  }

  if (text.includes("staj") || text.includes("intern")) {
    return "Staj başvurusu için CV'nde okulunu, bölümünü, sınıfını, öğrendiğin konuları ve varsa projelerini belirt. İş deneyimin yoksa sorun değil; okul projeleri, kulüp çalışmaları ve gerçek becerilerin de CV'nde yer alabilir.";
  }

  if (text.includes("deneyim") || text.includes("iş tecrübesi")) {
    return "Henüz iş deneyimin yoksa bu bölümü boş bırakabilir veya kaldırabilirsin. Bunun yerine okul projelerini, gönüllü çalışmalarını, kulüp etkinliklerini ve katıldığın eğitimleri ekleyebilirsin. Gerçek olmayan iş deneyimi yazmanı önermem.";
  }

  if (text.includes("eğitim") || text.includes("okul")) {
    return "Eğitim bölümünde okulunun adını, bölümünü, eğitim tarihlerini ve devam ettiğin sınıfı belirtebilirsin. Öğrenci CV'sinde güncel eğitim bilgilerini açıkça göstermek önemlidir.";
  }

  if (text.includes("ats")) {
    return "ATS, iş başvurularında CV'leri taramak için kullanılan sistemlerin genel adıdır. CV'nde sade başlıklar, okunabilir yazı tipi ve anlaşılır bilgiler kullan. Karmaşık tablolar, gereksiz grafikler ve abartılı tasarımlar bazı sistemlerde sorun çıkarabilir.";
  }

  if (text.includes("pdf") || text.includes("indirme")) {
    return "PDF indirmeden önce adını, iletişim bilgilerini, eğitimini ve yeteneklerini kontrol et. Yazım hatalarını düzelt ve PDF'yi açarak sayfa düzeninin düzgün göründüğünden emin ol.";
  }

  if (text.includes("ingilizce") || text.includes("dil")) {
    return "Dil bölümünde bildiğin dilleri ve seviyelerini dürüstçe belirt. Örneğin başlangıç, orta veya ileri seviye kullanabilirsin. Seviyeni olduğundan yüksek göstermemelisin.";
  }

  if (text.includes("nasıl") || text.includes("yardım")) {
    return "Sana CV hazırlama konusunda yardımcı olabilirim. Profil özeti, eğitim, yetenekler, projeler, sertifikalar ve staj başvuruları hakkında sorular sorabilirsin. İstersen CV'ne eklemek istediğin metni de buraya yazabilirsin.";
  }

  return "Bu konuda sana genel CV önerileri sunabilirim. Daha iyi yardımcı olabilmem için CV'nin hangi bölümüyle ilgili olduğunu biraz daha açık anlatabilirsin. Örneğin profil özeti, yetenekler, eğitim, projeler veya staj başvurusu.";
};

app.post("/api/ai/improve", rateLimit, requireAccess, (req, res) => {
  try {
    const kind = clean(req.body?.kind, 40);
    const text = clean(req.body?.text, 4000);

    if (!text) {
      return res.status(400).json({
        error: "İyileştirilecek metin boş olamaz.",
      });
    }

    res.json({ text: improveText(kind, text) });
  } catch (error) {
    console.error("Metin düzenleme hatası:", error);
    res.status(500).json({
      error: "Metin düzenlenirken bir hata oluştu.",
    });
  }
});

// Hem { messages: [...] } hem { message: "..." } formatını kabul eder.
app.post("/api/ai/chat", rateLimit, requireAccess, (req, res) => {
  try {
    const incoming = req.body?.messages;

    const messages = Array.isArray(incoming)
      ? incoming
      : typeof req.body?.message === "string"
        ? [{ role: "user", content: req.body.message }]
        : [];

    if (!messages.length) {
      return res.status(400).json({ error: "Mesaj gönderilmedi." });
    }

    const validMessages = messages
      .slice(-10)
      .filter(
        (item) =>
          ["user", "assistant"].includes(item?.role) &&
          typeof item?.content === "string" &&
          item.content.trim()
      );

    if (
      !validMessages.length ||
      validMessages[validMessages.length - 1].role !== "user"
    ) {
      return res.status(400).json({
        error: "Geçerli bir kullanıcı mesajı gerekli.",
      });
    }

    const lastMessage = clean(
      validMessages[validMessages.length - 1].content,
      2000
    );

    const reply = getAssistantReply(lastMessage);

    res.json({
      text: reply,
      reply,
      message: reply,
    });
  } catch (error) {
    console.error("CV asistanı hatası:", error);
    res.status(500).json({
      error: "Asistan yanıt verirken bir hata oluştu.",
    });
  }
});

// --------------------------------------------------
// PDF YAZI BOYUTLARI
// --------------------------------------------------

const defaults = {
  name: 26,
  headline: 15,
  section: 13,
  item: 12,
  body: 10,
  contact: 9,
};

const getFontSizes = (input = {}) => {
  const result = {};

  for (const key of Object.keys(defaults)) {
    const value = Number(input?.[key] ?? defaults[key]);

    result[key] = Number.isFinite(value)
      ? Math.min(30, Math.max(8, value))
      : defaults[key];
  }

  return result;
};

// --------------------------------------------------
// PDF RENKLERİ
// --------------------------------------------------

const pdfThemes = {
  modern: {
    primary: "#172D4B",
    accent: "#5799D5",
    text: "#202938",
    muted: "#667085",
    sidebar: "#172D4B",
    sidebarText: "#FFFFFF",
    light: "#EAF1F8",
  },
  minimal: {
    primary: "#202938",
    accent: "#98A2B3",
    text: "#202938",
    muted: "#667085",
    sidebar: "#FFFFFF",
    sidebarText: "#202938",
    light: "#F5F6F8",
  },
  classic: {
    primary: "#26364A",
    accent: "#9B8058",
    text: "#202938",
    muted: "#667085",
    sidebar: "#FFFFFF",
    sidebarText: "#202938",
    light: "#F4F1EB",
  },
  creative: {
    primary: "#663D9B",
    accent: "#E69B54",
    text: "#29243A",
    muted: "#716A80",
    sidebar: "#F1EAFE",
    sidebarText: "#39265A",
    light: "#F8F4FF",
  },
  corporate: {
    primary: "#243B53",
    accent: "#3D8291",
    text: "#243B53",
    muted: "#627D98",
    sidebar: "#EAF1F7",
    sidebarText: "#243B53",
    light: "#F2F6FA",
  },
};

// --------------------------------------------------
// FOTOĞRAF KONTROLÜ
// --------------------------------------------------

function getPhotoBuffer(photo) {
  if (!photo) return null;

  if (typeof photo !== "string") {
    throw new Error("Fotoğraf biçimi geçersiz.");
  }

  const match = photo.match(
    /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/
  );

  if (!match) {
    throw new Error("Fotoğraf PNG veya JPG biçiminde olmalıdır.");
  }

  const buffer = Buffer.from(match[2], "base64");

  if (buffer.length > 4 * 1024 * 1024) {
    throw new Error("Fotoğraf 4 MB sınırını aşamaz.");
  }

  const isPNG =
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    );

  const isJPEG =
    buffer.length > 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  if (!isPNG && !isJPEG) {
    throw new Error("Fotoğraf dosyası okunamadı.");
  }

  return buffer;
}

// --------------------------------------------------
// PDF OLUŞTURMA
// --------------------------------------------------

app.post("/api/cv/pdf", rateLimit, requireAccess, (req, res) => {
  let doc;

  try {
    const payload = req.body || {};
    const cv = payload.cv || payload;

    const mode = payload.mode ?? cv.mode ?? "general";
    const templateValue = payload.template ?? cv.template;
    const photo = payload.photo ?? cv.photo;
    const fontSizes = payload.fontSizes ?? cv.fontSizes;

    const personal = cv.personal || {};
    const student = cv.student || {};
    const sizes = getFontSizes(fontSizes);

    const allowedTemplates = [
      "modern",
      "minimal",
      "classic",
      "creative",
      "corporate",
    ];

    const template = allowedTemplates.includes(templateValue)
      ? templateValue
      : "modern";

    const theme = pdfThemes[template];
    const fullName = clean(personal.fullName, 120) || "CV";
    const photoBuffer = getPhotoBuffer(photo);

    const W = 595.28;
    const H = 841.89;
    const M = 46;
    const TOP = 48;
    const BOTTOM = H - 48;
    const usableWidth = W - M * 2;

    const contactItems = [
      personal.email,
      personal.phone,
      personal.city,
      personal.linkedin,
      personal.website,
    ].map((item) => clean(item, 180)).filter(Boolean);

    const skills = Array.isArray(cv.skills)
      ? cv.skills.map((item) => clean(item, 100)).filter(Boolean)
      : [];

    const languages = Array.isArray(cv.languages)
      ? cv.languages.filter((item) => clean(item?.name))
      : [];

    const experience = Array.isArray(cv.experience)
      ? cv.experience.filter(
          (item) => item.position || item.company || item.description
        )
      : [];

    const education = Array.isArray(cv.education)
      ? cv.education.filter(
          (item) => item.school || item.degree || item.department
        )
      : [];

    const projects = Array.isArray(cv.projects)
      ? cv.projects.filter((item) => item.name || item.description)
      : [];

    const activities = Array.isArray(cv.activities)
      ? cv.activities.filter((item) => item.name || item.description)
      : [];

    const certificates = Array.isArray(cv.certificates)
      ? cv.certificates.filter((item) => item.name)
      : [];

    doc = new PDFDocument({
      size: "A4",
      margins: { top: 42, bottom: 42, left: M, right: M },
      bufferPages: true,
      info: {
        Title: `${fullName} - CV`,
        Author: fullName,
        Subject: "Özgeçmiş",
      },
    });

    doc.registerFont(
      "CV-Regular",
      path.join(__dirname, "fonts", "DejaVuSans.ttf")
    );

    doc.registerFont(
      "CV-Bold",
      path.join(__dirname, "fonts", "DejaVuSans-Bold.ttf")
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="CV.pdf"'
    );

    doc.pipe(res);

    const font = (bold = false) =>
      bold ? "CV-Bold" : "CV-Regular";

    let mainX = M;
    let mainWidth = usableWidth;
    let mainY = TOP;
    let sidebarY = TOP;

    const isModern = template === "modern";
    const isMinimal = template === "minimal";
    const isClassic = template === "classic";
    const isCreative = template === "creative";
    const isCorporate = template === "corporate";

    const drawPageBackground = () => {
      if (isModern) {
        doc.save();
        doc.rect(0, 0, 190, H).fill(theme.sidebar);
        doc.restore();
      }

      if (isCorporate) {
        doc.save();
        doc.rect(0, 0, W, 145).fill(theme.primary);
        doc.rect(0, 145, 190, H - 145).fill(theme.light);
        doc.restore();
      }

      if (isCreative) {
        doc.save();
        doc.rect(0, 0, W, 145).fill(theme.primary);
        doc.rect(0, 145, 12, H - 145).fill(theme.accent);
        doc.restore();
      }

      if (isClassic) {
        doc.save();
        doc.rect(M, 36, usableWidth, 2).fill(theme.accent);
        doc.restore();
      }
    };

    doc.on("pageAdded", () => {
      drawPageBackground();
      mainY = isCreative ? 175 : isCorporate ? 165 : TOP;
    });

    drawPageBackground();

    const addText = (
      value,
      x,
      y,
      width,
      size = sizes.body,
      options = {}
    ) => {
      const text = clean(value);
      if (!text) return y;

      const selectedFont = font(Boolean(options.bold));

      doc
        .font(selectedFont)
        .fontSize(size)
        .fillColor(options.color || theme.text);

      const height = doc.heightOfString(text, {
        width,
        lineGap: options.lineGap ?? 3,
      });

      if (y + height > BOTTOM && !options.noPageBreak) {
        doc.addPage();

        y = isCreative ? 175 : isCorporate ? 165 : TOP;

        doc
          .font(selectedFont)
          .fontSize(size)
          .fillColor(options.color || theme.text);
      }

      doc.text(text, x, y, {
        width,
        lineGap: options.lineGap ?? 3,
        align: options.align || "left",
      });

      return y + height + (options.gap ?? 7);
    };

    const section = (title, x, y, width, options = {}) => {
      const color = options.color || theme.primary;
      const lineColor = options.lineColor || theme.accent;

      y = addText(
        clean(title).toLocaleUpperCase("tr-TR"),
        x,
        y,
        width,
        sizes.section,
        {
          bold: true,
          color,
          gap: 6,
          align: options.align || "left",
        }
      );

      doc.save();

      doc
        .moveTo(x, y)
        .lineTo(x + width, y)
        .lineWidth(options.lineWidth || 0.8)
        .strokeColor(lineColor)
        .stroke();

      doc.restore();

      return y + 12;
    };

    const entry = (title, subtitle, description, x, y, width) => {
      if (clean(title)) {
        y = addText(title, x, y, width, sizes.item, {
          bold: true,
          color: theme.text,
          gap: 3,
        });
      }

      if (clean(subtitle)) {
        y = addText(subtitle, x, y, width, sizes.contact, {
          color: theme.muted,
          gap: 4,
        });
      }

      if (clean(description)) {
        y = addText(description, x, y, width, sizes.body, {
          color: theme.text,
          gap: 10,
        });
      }

      return y;
    };

    const drawPhoto = (x, y, width, height) => {
      if (!photoBuffer) return y;

      try {
        doc.save();

        doc.image(photoBuffer, x, y, {
          fit: [width, height],
          align: "center",
          valign: "center",
        });

        doc.restore();
      } catch (error) {
        console.error("PDF fotoğraf hatası:", error.message);
      }

      return y + height + 14;
    };

    // MODERN ŞABLON

    if (isModern) {
      mainX = 215;
      mainWidth = W - mainX - M;

      sidebarY = drawPhoto(40, 45, 110, 110);

      sidebarY = addText(
        fullName,
        28,
        sidebarY,
        140,
        sizes.name,
        {
          bold: true,
          color: "#FFFFFF",
          gap: 7,
          noPageBreak: true,
        }
      );

      sidebarY = addText(
        personal.headline,
        28,
        sidebarY,
        140,
        sizes.contact,
        {
          color: "#DCE8F5",
          gap: 18,
          noPageBreak: true,
        }
      );

      if (contactItems.length) {
        sidebarY = section("İletişim", 28, sidebarY, 140, {
          color: "#FFFFFF",
          lineColor: "#5799D5",
        });

        for (const item of contactItems) {
          sidebarY = addText(item, 28, sidebarY, 140, sizes.contact, {
            color: "#FFFFFF",
            gap: 9,
            noPageBreak: true,
          });
        }
      }

      const studentDetails = [
        student.school,
        student.department,
        student.grade,
        student.expectedGraduation
          ? `Mezuniyet: ${student.expectedGraduation}`
          : "",
      ].map((item) => clean(item)).filter(Boolean);

      if (studentDetails.length) {
        sidebarY = section(
          "Eğitim Bilgisi",
          28,
          sidebarY + 12,
          140,
          {
            color: "#FFFFFF",
            lineColor: "#5799D5",
          }
        );

        sidebarY = addText(
          studentDetails.join("\n"),
          28,
          sidebarY,
          140,
          sizes.contact,
          {
            color: "#FFFFFF",
            gap: 8,
            noPageBreak: true,
          }
        );
      }

      if (skills.length) {
        sidebarY = section(
          "Yetenekler",
          28,
          sidebarY + 12,
          140,
          {
            color: "#FFFFFF",
            lineColor: "#5799D5",
          }
        );

        for (const skill of skills) {
          sidebarY = addText(
            `• ${skill}`,
            28,
            sidebarY,
            140,
            sizes.contact,
            {
              color: "#FFFFFF",
              gap: 6,
              noPageBreak: true,
            }
          );
        }
      }

      if (languages.length) {
        sidebarY = section(
          "Diller",
          28,
          sidebarY + 12,
          140,
          {
            color: "#FFFFFF",
            lineColor: "#5799D5",
          }
        );

        for (const item of languages) {
          sidebarY = addText(
            `${clean(item.name)}${item.level ? ` (${clean(item.level)})` : ""}`,
            28,
            sidebarY,
            140,
            sizes.contact,
            {
              color: "#FFFFFF",
              gap: 6,
              noPageBreak: true,
            }
          );
        }
      }

      mainY = TOP + 4;
    }

    // MINIMAL ŞABLON

    if (isMinimal) {
      mainX = M;
      mainWidth = usableWidth;

      if (photoBuffer) {
        drawPhoto(W - M - 86, 45, 86, 86);
      }

      mainY = addText(
        fullName,
        M,
        55,
        photoBuffer ? usableWidth - 105 : usableWidth,
        sizes.name + 2,
        {
          bold: true,
          color: "#202938",
          gap: 5,
        }
      );

      mainY = addText(
        personal.headline,
        M,
        mainY,
        usableWidth,
        sizes.headline,
        {
          color: theme.muted,
          gap: 10,
        }
      );

      mainY = addText(
        contactItems.join("   ·   "),
        M,
        mainY,
        usableWidth,
        sizes.contact,
        {
          color: theme.muted,
          gap: 22,
        }
      );

      doc.save();

      doc
        .moveTo(M, mainY)
        .lineTo(W - M, mainY)
        .lineWidth(0.6)
        .strokeColor("#D9DEE7")
        .stroke();

      doc.restore();

      mainY += 20;
    }

    // CLASSIC ŞABLON

    if (isClassic) {
      mainX = M;
      mainWidth = usableWidth;

      mainY = addText(
        fullName,
        M,
        65,
        usableWidth,
        sizes.name + 2,
        {
          bold: true,
          color: theme.primary,
          align: "center",
          gap: 7,
        }
      );

      mainY = addText(
        personal.headline,
        M,
        mainY,
        usableWidth,
        sizes.headline,
        {
          color: theme.muted,
          align: "center",
          gap: 9,
        }
      );

      mainY = addText(
        contactItems.join("   |   "),
        M,
        mainY,
        usableWidth,
        sizes.contact,
        {
          color: theme.muted,
          align: "center",
          gap: 15,
        }
      );

      if (photoBuffer) {
        mainY = drawPhoto((W - 76) / 2, mainY, 76, 76);
      }

      doc.save();

      doc
        .moveTo(M, mainY)
        .lineTo(W - M, mainY)
        .lineWidth(1.5)
        .strokeColor(theme.accent)
        .stroke();

      doc.restore();

      mainY += 18;
    }

    // CREATIVE ŞABLON

    if (isCreative) {
      mainX = 48;
      mainWidth = W - 96;

      if (photoBuffer) {
        drawPhoto(W - 145, 28, 88, 88);
      }

      mainY = addText(
        fullName,
        45,
        35,
        photoBuffer ? 340 : 500,
        sizes.name + 2,
        {
          bold: true,
          color: "#FFFFFF",
          gap: 6,
        }
      );

      mainY = addText(
        personal.headline,
        45,
        mainY,
        photoBuffer ? 340 : 500,
        sizes.headline,
        {
          color: "#F0E8FF",
          gap: 8,
        }
      );

      mainY = addText(
        contactItems.join("   •   "),
        45,
        mainY,
        500,
        sizes.contact,
        {
          color: "#FFFFFF",
          gap: 8,
        }
      );

      mainY = 175;
    }

    // CORPORATE ŞABLON

    if (isCorporate) {
      mainX = 220;
      mainWidth = W - mainX - M;

      if (photoBuffer) {
        drawPhoto(38, 25, 78, 78);
      }

      const headerX = photoBuffer ? 135 : 42;
      const headerWidth = photoBuffer ? 420 : 510;

      addText(
        fullName,
        headerX,
        38,
        headerWidth,
        sizes.name,
        {
          bold: true,
          color: "#FFFFFF",
          gap: 5,
        }
      );

      addText(
        personal.headline,
        headerX,
        76,
        headerWidth,
        sizes.headline,
        {
          color: "#DCE8F0",
          gap: 5,
        }
      );

      addText(
        contactItems.join("   |   "),
        42,
        116,
        510,
        sizes.contact,
        {
          color: "#FFFFFF",
          gap: 5,
        }
      );

      let leftY = 170;

      leftY = section("İletişim", 28, leftY, 145, {
        color: theme.primary,
        lineColor: theme.accent,
      });

      for (const item of contactItems) {
        leftY = addText(item, 28, leftY, 145, sizes.contact, {
          color: theme.text,
          gap: 8,
        });
      }

      const studentDetails = [
        student.school,
        student.department,
        student.grade,
        student.expectedGraduation
          ? `Mezuniyet: ${student.expectedGraduation}`
          : "",
      ].map((item) => clean(item)).filter(Boolean);

      if (studentDetails.length) {
        leftY = section(
          "Eğitim Bilgisi",
          28,
          leftY + 10,
          145,
          {
            color: theme.primary,
            lineColor: theme.accent,
          }
        );

        leftY = addText(
          studentDetails.join("\n"),
          28,
          leftY,
          145,
          sizes.contact,
          {
            color: theme.text,
            gap: 7,
          }
        );
      }

      if (skills.length) {
        leftY = section(
          "Yetkinlikler",
          28,
          leftY + 10,
          145,
          {
            color: theme.primary,
            lineColor: theme.accent,
          }
        );

        for (const skill of skills) {
          leftY = addText(
            `• ${skill}`,
            28,
            leftY,
            145,
            sizes.contact,
            {
              color: theme.text,
              gap: 6,
            }
          );
        }
      }

      if (languages.length) {
        leftY = section(
          "Diller",
          28,
          leftY + 10,
          145,
          {
            color: theme.primary,
            lineColor: theme.accent,
          }
        );

        for (const item of languages) {
          leftY = addText(
            `${clean(item.name)}${item.level ? ` (${clean(item.level)})` : ""}`,
            28,
            leftY,
            145,
            sizes.contact,
            {
              color: theme.text,
              gap: 6,
            }
          );
        }
      }

      mainY = 165;
    }

    // ANA SÜTUN BÖLÜMLERİ

    const drawMainSection = (title, callback) => {
      mainY = section(title, mainX, mainY, mainWidth);
      mainY = callback(mainY);
      mainY += 5;
    };

    if (mode === "student") {
      const studentInfo = [
        student.school,
        student.grade,
        student.department,
        student.expectedGraduation
          ? `Beklenen mezuniyet: ${clean(student.expectedGraduation)}`
          : "",
      ].map((item) => clean(item)).filter(Boolean);

      if (!isModern && !isCorporate && studentInfo.length) {
        drawMainSection("Öğrenci Profili", (y) =>
          addText(
            studentInfo.join(" | "),
            mainX,
            y,
            mainWidth,
            sizes.body
          )
        );
      }

      if (clean(student.objective)) {
        drawMainSection("Kariyer Hedefi", (y) =>
          addText(
            student.objective,
            mainX,
            y,
            mainWidth,
            sizes.body
          )
        );
      }
    }

    if (clean(personal.summary)) {
      drawMainSection(
        isClassic ? "Hakkımda" : "Profil",
        (y) =>
          addText(
            personal.summary,
            mainX,
            y,
            mainWidth,
            sizes.body
          )
      );
    }

    // DENEYİM

    if (experience.length) {
      drawMainSection("İş Deneyimi", (y) => {
        experience.forEach((item) => {
          y = entry(
            [clean(item.position), clean(item.company)]
              .filter(Boolean)
              .join(" — "),
            dateRange(item.startDate, item.endDate),
            item.description,
            mainX,
            y,
            mainWidth
          );
        });

        return y;
      });
    }

    // EĞİTİM

    if (education.length) {
      drawMainSection("Eğitim", (y) => {
        education.forEach((item) => {
          y = entry(
            [clean(item.degree), clean(item.school)]
              .filter(Boolean)
              .join(" — "),
            [
              clean(item.department),
              dateRange(item.startDate, item.endDate),
            ].filter(Boolean).join(" | "),
            item.description,
            mainX,
            y,
            mainWidth
          );
        });

        return y;
      });
    }

    // PROJELER

    if (projects.length) {
      drawMainSection("Projeler", (y) => {
        projects.forEach((item) => {
          y = entry(
            item.name,
            [clean(item.role), clean(item.date)]
              .filter(Boolean)
              .join(" | "),
            item.description,
            mainX,
            y,
            mainWidth
          );
        });

        return y;
      });
    }

    // ETKİNLİKLER

    if (activities.length) {
      drawMainSection("Kulüp ve Etkinlikler", (y) => {
        activities.forEach((item) => {
          y = entry(
            item.name,
            [clean(item.organization), clean(item.date)]
              .filter(Boolean)
              .join(" | "),
            item.description,
            mainX,
            y,
            mainWidth
          );
        });

        return y;
      });
    }

    // SERTİFİKALAR

    if (certificates.length) {
      drawMainSection("Sertifikalar", (y) => {
        certificates.forEach((item) => {
          y = entry(
            item.name,
            [clean(item.institution), clean(item.date)]
              .filter(Boolean)
              .join(" | "),
            "",
            mainX,
            y,
            mainWidth
          );
        });

        return y;
      });
    }

    // YETENEKLER

    if (!isModern && !isCorporate && skills.length) {
      drawMainSection("Yetenekler", (y) =>
        addText(
          skills.join("   •   "),
          mainX,
          y,
          mainWidth,
          sizes.body
        )
      );
    }

    // DİLLER

    if (!isModern && !isCorporate && languages.length) {
      drawMainSection("Diller", (y) =>
        addText(
          languages
            .map((item) =>
              `${clean(item.name)}${item.level ? ` (${clean(item.level)})` : ""}`
            )
            .join("   •   "),
          mainX,
          y,
          mainWidth,
          sizes.body
        )
      );
    }

    // SAYFA NUMARALARI

    const pages = doc.bufferedPageRange();

    for (
      let pageIndex = pages.start;
      pageIndex < pages.start + pages.count;
      pageIndex++
    ) {
      doc.switchToPage(pageIndex);

      doc
        .font("CV-Regular")
        .fontSize(8)
        .fillColor(theme.muted)
        .text(
          `${pageIndex + 1} / ${pages.count}`,
          M,
          H - 28,
          {
            width: usableWidth,
            align: "right",
          }
        );
    }

    doc.end();
  } catch (error) {
    console.error("PDF oluşturma hatası:", error);

    if (!res.headersSent) {
      res.status(500).json({
        error: error.message || "PDF oluşturulurken bir hata oluştu.",
      });
    } else if (doc) {
      doc.destroy(error);
    } else {
      res.end();
    }
  }
});

// --------------------------------------------------
// WORD (DOCX) OLUŞTURMA
// --------------------------------------------------

app.post("/api/cv/docx", rateLimit, requireAccess, async (req, res) => {
  try {
    const payload = req.body || {};
    const cv = payload.cv || payload;

    const personal = cv.personal || {};
    const student = cv.student || {};
    const mode = payload.mode ?? cv.mode ?? "general";

    const fullName = clean(personal.fullName, 120) || "CV";
    const paragraphs = [];

    const addText = (value, options = {}) => {
      const text = clean(value, 4000);
      if (!text) return;

      paragraphs.push(
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold: Boolean(options.bold),
              size: options.size || 22,
              color: options.color || "202938",
            }),
          ],
          spacing: {
            before: options.before ?? 0,
            after: options.after ?? 120,
          },
        })
      );
    };

    const addSection = (title) => {
      paragraphs.push(
        new Paragraph({
          text: clean(title).toLocaleUpperCase("tr-TR"),
          heading: HeadingLevel.HEADING_1,
          spacing: {
            before: 300,
            after: 140,
          },
        })
      );
    };

    const addEntry = (title, subtitle, description) => {
      if (clean(title)) {
        addText(title, {
          bold: true,
          size: 24,
          after: 50,
        });
      }

      if (clean(subtitle)) {
        addText(subtitle, {
          size: 19,
          color: "667085",
          after: 70,
        });
      }

      if (clean(description)) {
        addText(description, {
          size: 21,
          after: 180,
        });
      }
    };

    // AD VE İLETİŞİM

    addText(fullName, {
      bold: true,
      size: 36,
      color: "172D4B",
      after: 80,
    });

    addText(personal.headline, {
      size: 25,
      color: "5799D5",
      after: 160,
    });

    const contactItems = [
      personal.email,
      personal.phone,
      personal.city,
      personal.linkedin,
      personal.website,
    ].map((item) => clean(item, 180)).filter(Boolean);

    if (contactItems.length) {
      addText(contactItems.join("  |  "), {
        size: 18,
        color: "667085",
        after: 250,
      });
    }

    // ÖĞRENCİ BİLGİLERİ

    if (mode === "student") {
      const studentInfo = [
        student.school,
        student.department,
        student.grade,
        student.expectedGraduation
          ? `Beklenen mezuniyet: ${clean(student.expectedGraduation)}`
          : "",
      ].map((item) => clean(item)).filter(Boolean);

      if (studentInfo.length) {
        addSection("Öğrenci Bilgileri");
        addText(studentInfo.join("  |  "));
      }

      if (clean(student.objective)) {
        addSection("Kariyer Hedefi");
        addText(student.objective);
      }
    }

    // PROFİL

    if (clean(personal.summary)) {
      addSection("Profil");
      addText(personal.summary);
    }

    // DENEYİM

    const experience = Array.isArray(cv.experience)
      ? cv.experience.filter(
          (item) => item.position || item.company || item.description
        )
      : [];

    if (experience.length) {
      addSection("İş Deneyimi");

      for (const item of experience) {
        addEntry(
          [clean(item.position), clean(item.company)]
            .filter(Boolean)
            .join(" — "),
          dateRange(item.startDate, item.endDate),
          item.description
        );
      }
    }

    // EĞİTİM

    const education = Array.isArray(cv.education)
      ? cv.education.filter(
          (item) => item.school || item.degree || item.department
        )
      : [];

    if (education.length) {
      addSection("Eğitim");

      for (const item of education) {
        addEntry(
          [clean(item.degree), clean(item.school)]
            .filter(Boolean)
            .join(" — "),
          [
            clean(item.department),
            dateRange(item.startDate, item.endDate),
          ].filter(Boolean).join(" | "),
          item.description
        );
      }
    }

    // PROJELER

    const projects = Array.isArray(cv.projects)
      ? cv.projects.filter((item) => item.name || item.description)
      : [];

    if (projects.length) {
      addSection("Projeler");

      for (const item of projects) {
        addEntry(
          item.name,
          [clean(item.role), clean(item.date)]
            .filter(Boolean)
            .join(" | "),
          item.description
        );
      }
    }

    // ETKİNLİKLER

    const activities = Array.isArray(cv.activities)
      ? cv.activities.filter((item) => item.name || item.description)
      : [];

    if (activities.length) {
      addSection("Kulüp ve Etkinlikler");

      for (const item of activities) {
        addEntry(
          item.name,
          [clean(item.organization), clean(item.date)]
            .filter(Boolean)
            .join(" | "),
          item.description
        );
      }
    }

    // SERTİFİKALAR

    const certificates = Array.isArray(cv.certificates)
      ? cv.certificates.filter((item) => item.name)
      : [];

    if (certificates.length) {
      addSection("Sertifikalar");

      for (const item of certificates) {
        addEntry(
          item.name,
          [clean(item.institution), clean(item.date)]
            .filter(Boolean)
            .join(" | "),
          ""
        );
      }
    }

    // YETENEKLER

    const skills = Array.isArray(cv.skills)
      ? cv.skills.map((item) => clean(item, 100)).filter(Boolean)
      : [];

    if (skills.length) {
      addSection("Yetenekler");

      addText(
        skills.join("  •  "),
        { size: 21 }
      );
    }

    // DİLLER

    const languages = Array.isArray(cv.languages)
      ? cv.languages.filter((item) => clean(item?.name))
      : [];

    if (languages.length) {
      addSection("Diller");

      for (const item of languages) {
        addText(
          `${clean(item.name)}${item.level ? ` (${clean(item.level)})` : ""}`,
          { size: 21 }
        );
      }
    }

    const document = new Document({
      creator: "CV Studio",
      title: `${fullName} - CV`,
      description: "CV Studio ile oluşturulmuş özgeçmiş",
      sections: [
        {
          properties: {},
          children: paragraphs,
        },
      ],
    });

    const buffer = await Packer.toBuffer(document);

    const safeName = fullName
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
      .trim()
      .slice(0, 80) || "CV";

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="CV.docx"; filename*=UTF-8''${encodeURIComponent(safeName)}.docx`
    );

    res.send(buffer);
  } catch (error) {
    console.error("Word oluşturma hatası:", error);

    if (!res.headersSent) {
      res.status(500).json({
        error: "Word dosyası oluşturulamadı.",
      });
    }
  }
});

// --------------------------------------------------
// API KONTROLÜ
// --------------------------------------------------

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    ai: true,
    assistant: "free-local",
    accessSystem: hasSupabaseConfig,
  });
});

// --------------------------------------------------
// REACT BUILD
// --------------------------------------------------

const distPath = path.resolve(__dirname, "../dist");

app.use(express.static(distPath));

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(path.join(distPath, "index.html"), (err) => {
    if (err) next(err);
  });
});

// --------------------------------------------------
// SUNUCU
// --------------------------------------------------

const port = process.env.PORT || 3001;

app.listen(port, () => {
  console.log(`CV Studio API hazır: http://localhost:${port}`);

  if (!hasSupabaseConfig) {
    console.warn("UYARI: Supabase ortam değişkenleri eksik.");
  }
});
