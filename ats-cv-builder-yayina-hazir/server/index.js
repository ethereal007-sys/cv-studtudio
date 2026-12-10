
import express from "express";
import cors from "cors";
import PDFDocument from "pdfkit";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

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
    requestCounts.set(ip, {
      count: 1,
      resetAt: now + 60000,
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

// --------------------------------------------------
// SUPABASE
// --------------------------------------------------

const SUPABASE_URL = clean(process.env.SUPABASE_URL, 300)
  .replace(/\/+$/, "");

const SUPABASE_KEY = clean(
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  500
);

const hasSupabaseConfig = Boolean(
  SUPABASE_URL && SUPABASE_KEY
);

async function supabaseRequest(endpoint, options = {}) {
  if (!hasSupabaseConfig) {
    throw new Error("Supabase ortam değişkenleri eksik.");
  }

  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/${endpoint}`,
    {
      method: options.method || "GET",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        Prefer: options.prefer || "return=representation",
        ...options.headers,
      },
      body: options.body
        ? JSON.stringify(options.body)
        : undefined,
    }
  );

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
    console.error(
      "Supabase hata kodu:",
      response.status,
      data?.message || data?.code || "Bilinmeyen hata"
    );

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

  const rows = await supabaseRequest(
    `access_codes?${query.toString()}`
  );

  return rows[0] || null;
}

async function findCodeByDevice(deviceHash) {
  const query = new URLSearchParams({
    select: "id,is_active,activated_at",
    device_hash: `eq.${deviceHash}`,
    is_active: "eq.true",
    limit: "1",
  });

  const rows = await supabaseRequest(
    `access_codes?${query.toString()}`
  );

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

    const deviceHash = sha256(token);
    const access = await findCodeByDevice(deviceHash);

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
    const deviceHash = sha256(token);

    if (!hasSupabaseConfig) {
      return res.status(503).json({
        authorized: false,
        error: "Erişim sistemi henüz yapılandırılmadı.",
      });
    }

    const access = await findCodeByDevice(deviceHash);

    res.json({
      authorized: Boolean(access),
    });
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

      await supabaseRequest(
        `access_codes?${query.toString()}`,
        {
          method: "PATCH",
          body: {
            device_hash: deviceHash,
            activated_at: new Date().toISOString(),
          },
        }
      );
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

    return res.json({
      success: true,
      message: "Giriş başarılı.",
    });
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

app.post(
  "/api/admin/codes/generate",
  rateLimit,
  requireAdmin,
  async (_req, res) => {
    try {
      const generatedCodes = [];
      const records = [];

      for (let i = 0; i < 50; i++) {
        const code = makeAccessCode();

        generatedCodes.push(code);

        records.push({
          code_hash: sha256(code),
          device_hash: null,
          is_active: true,
        });
      }

      await supabaseRequest("access_codes", {
        method: "POST",
        body: records,
      });

      res.json({
        success: true,
        count: generatedCodes.length,
        codes: generatedCodes,
        warning:
          "Kodları şimdi güvenli bir yere kaydet. Daha sonra açık hâlleri tekrar gösterilemez.",
      });
    } catch (error) {
      console.error("Kod oluşturma:", error.message);

      res.status(500).json({
        error: "Kodlar oluşturulamadı. Tekrar deneyebilirsin.",
      });
    }
  }
);

// --------------------------------------------------
// KODLARI LİSTELE
// --------------------------------------------------

app.get(
  "/api/admin/codes",
  rateLimit,
  requireAdmin,
  async (_req, res) => {
    try {
      const query = new URLSearchParams({
        select: "id,is_active,created_at,activated_at,device_hash",
        order: "created_at.desc",
      });

      const rows = await supabaseRequest(
        `access_codes?${query.toString()}`
      );

      const codes = rows.map((row) => ({
        id: row.id,
        is_active: row.is_active,
        created_at: row.created_at,
        activated_at: row.activated_at,
        is_bound: Boolean(row.device_hash),
      }));

      res.json({ codes });
    } catch (error) {
      console.error("Kod listeleme:", error.message);

      res.status(500).json({
        error: "Kodlar listelenemedi.",
      });
    }
  }
);

// --------------------------------------------------
// KOD İPTAL ET
// --------------------------------------------------

app.post(
  "/api/admin/codes/:id/revoke",
  rateLimit,
  requireAdmin,
  async (req, res) => {
    try {
      const id = clean(req.params.id, 60);

      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return res.status(400).json({
          error: "Geçersiz kod kimliği.",
        });
      }

      const query = new URLSearchParams({
        id: `eq.${id}`,
      });

      await supabaseRequest(
        `access_codes?${query.toString()}`,
        {
          method: "PATCH",
          body: { is_active: false },
        }
      );

      res.json({
        success: true,
        message: "Kod iptal edildi.",
      });
    } catch (error) {
      console.error("Kod iptali:", error.message);

      res.status(500).json({
        error: "Kod iptal edilemedi.",
      });
    }
  }
);

// --------------------------------------------------
// TARAYICI BAĞLANTISINI SIFIRLA
// --------------------------------------------------

app.post(
  "/api/admin/codes/:id/reset",
  rateLimit,
  requireAdmin,
  async (req, res) => {
    try {
      const id = clean(req.params.id, 60);

      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return res.status(400).json({
          error: "Geçersiz kod kimliği.",
        });
      }

      const query = new URLSearchParams({
        id: `eq.${id}`,
      });

      await supabaseRequest(
        `access_codes?${query.toString()}`,
        {
          method: "PATCH",
          body: {
            device_hash: null,
            activated_at: null,
          },
        }
      );

      res.json({
        success: true,
        message: "Tarayıcı bağlantısı sıfırlandı.",
      });
    } catch (error) {
      console.error("Bağlantı sıfırlama:", error.message);

      res.status(500).json({
        error: "Bağlantı sıfırlanamadı.",
      });
    }
  }
);

// --------------------------------------------------
// GERİ BİLDİRİM
// --------------------------------------------------

app.post(
  "/api/feedback",
  rateLimit,
  requireAccess,
  async (req, res) => {
    try {
      const allowedCategories = [
        "Hata bildirimi",
        "Öneri",
        "Şikâyet",
        "Diğer",
      ];

      const category = clean(
        req.body?.category || "Hata bildirimi",
        40
      );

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

      return res.status(201).json({
        success: true,
        message: "Geri bildirimin başarıyla gönderildi.",
        id: rows?.[0]?.id || null,
      });
    } catch (error) {
      console.error("Geri bildirim hatası:", error.message);

      return res.status(500).json({
        error: "Geri bildirim gönderilemedi. Daha sonra tekrar dene.",
      });
    }
  }
);

app.get(
  "/api/admin/feedback",
  rateLimit,
  requireAdmin,
  async (_req, res) => {
    try {
      const query = new URLSearchParams({
        select: "id,category,message,contact,status,created_at",
        order: "created_at.desc",
      });

      const feedback = await supabaseRequest(
        `feedback?${query.toString()}`
      );

      return res.json({ feedback });
    } catch (error) {
      console.error("Geri bildirim listeleme:", error.message);

      return res.status(500).json({
        error: "Geri bildirimler yüklenemedi.",
      });
    }
  }
);

app.patch(
  "/api/admin/feedback/:id",
  rateLimit,
  requireAdmin,
  async (req, res) => {
    try {
      const id = clean(req.params.id, 60);
      const status = clean(req.body?.status, 30);

      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        return res.status(400).json({
          error: "Geçersiz geri bildirim kimliği.",
        });
      }

      if (!["Yeni", "Okundu", "Çözüldü"].includes(status)) {
        return res.status(400).json({
          error: "Geçersiz geri bildirim durumu.",
        });
      }

      const query = new URLSearchParams({
        id: `eq.${id}`,
      });

      await supabaseRequest(
        `feedback?${query.toString()}`,
        {
          method: "PATCH",
          body: { status },
        }
      );

      return res.json({
        success: true,
        message: "Geri bildirim durumu güncellendi.",
      });
    } catch (error) {
      console.error("Geri bildirim güncelleme:", error.message);

      return res.status(500).json({
        error: "Durum güncellenemedi.",
      });
    }
  }
);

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

  text =
    text.charAt(0).toLocaleUpperCase("tr-TR") +
    text.slice(1);

  if (!/[.!?…]$/.test(text)) {
    text += ".";
  }

  return text;
};

// --------------------------------------------------
// CV ASİSTANI
// --------------------------------------------------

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

  if (text.includes("yetenek") || text.includes("beceri")) {
    return "Yetenekler bölümüne gerçekten sahip olduğun becerileri ekle. Örneğin bilgisayar kullanımı, iletişim, takım çalışması, zaman yönetimi, yabancı dil ve teknik program bilgileri. Bilmediğin programları veya sahip olmadığın becerileri yazma.";
  }

  if (text.includes("staj") || text.includes("intern")) {
    return "Staj başvurusu için CV'nde okulunu, bölümünü, sınıfını, öğrendiğin konuları ve varsa projelerini belirt. İş deneyimin yoksa sorun değil; okul projeleri, kulüp çalışmaları ve gerçek becerilerin de CV'nde yer alabilir.";
  }

  if (
    text.includes("deneyim") ||
    text.includes("iş tecrübesi")
  ) {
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

app.post(
  "/api/ai/improve",
  rateLimit,
  requireAccess,
  (req, res) => {
    try {
      const kind = clean(req.body?.kind, 40);
      const text = clean(req.body?.text, 4000);

      if (!text) {
        return res.status(400).json({
          error: "İyileştirilecek metin boş olamaz.",
        });
      }

      res.json({
        text: improveText(kind, text),
      });
    } catch (error) {
      console.error("Metin düzenleme hatası:", error);

      res.status(500).json({
        error: "Metin düzenlenirken bir hata oluştu.",
      });
    }
  }
);

app.post(
  "/api/ai/chat",
  rateLimit,
  requireAccess,
  (req, res) => {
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

      res.json({
        text: getAssistantReply(lastMessage),
      });
    } catch (error) {
      console.error("CV asistanı hatası:", error);

      res.status(500).json({
        error: "Asistan yanıt verirken bir hata oluştu.",
      });
    }
  }
);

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
    const value = Number(input[key] ?? defaults[key]);

    result[key] = Number.isFinite(value)
      ? Math.min(30, Math.max(8, value))
      : defaults[key];
  }

  return result;
};

// --------------------------------------------------
// PDF ŞABLON RENKLERİ
// --------------------------------------------------

const pdfThemes = {
  modern: {
    primary: "#172D4B",
    accent: "#4C8DCE",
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
// PDF FOTOĞRAF KONTROLÜ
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
    throw new Error(
      "Fotoğraf PNG veya JPG biçiminde olmalıdır."
    );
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

app.post(
  "/api/cv/pdf",
  rateLimit,
  requireAccess,
  (req, res) => {
    let doc;

    try {
      const cv = req.body || {};
      const personal = cv.personal || {};
      const student = cv.student || {};
      const sizes = getFontSizes(cv.fontSizes);

      const allowedTemplates = [
        "modern",
        "minimal",
        "classic",
        "creative",
        "corporate",
      ];

      const template = allowedTemplates.includes(cv.template)
        ? cv.template
        : "modern";

      const theme = pdfThemes[template];
      const fullName = clean(personal.fullName, 120) || "CV";
      const photoBuffer = getPhotoBuffer(cv.photo);

      const safeFileName =
        fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "resume";

      const pageWidth = 595.28;
      const pageHeight = 841.89;
      const margin = 48;
      const topY = 48;
      const bottomY = pageHeight - 48;
      const usableWidth = pageWidth - margin * 2;

      const twoColumn = [
        "modern",
        "creative",
        "corporate",
      ].includes(template);

      const sidebarWidth = template === "modern" ? 165 : 155;
      const sidebarX = margin;
      const sidebarInnerX = sidebarX + 12;
      const sidebarInnerWidth = sidebarWidth - 24;

      // Ana sütun bütün sayfalarda aynı yerde kalır.
      const mainX = twoColumn
        ? margin + sidebarWidth + 24
        : margin;

      const mainWidth = twoColumn
        ? pageWidth - margin - mainX
        : usableWidth;

      const isClassic = template === "classic";

      const contactItems = [
        personal.email,
        personal.phone,
        personal.city,
        personal.linkedin,
        personal.website,
      ]
        .map((item) => clean(item, 180))
        .filter(Boolean);

      const skills = Array.isArray(cv.skills)
        ? cv.skills.map((item) => clean(item, 100)).filter(Boolean)
        : [];

      const languages = Array.isArray(cv.languages)
        ? cv.languages.filter((item) => clean(item?.name))
        : [];

      const experience = Array.isArray(cv.experience)
        ? cv.experience.filter((item) =>
            item.role || item.company || item.description
          )
        : [];

      const education = Array.isArray(cv.education)
        ? cv.education.filter((item) =>
            item.school || item.degree
          )
        : [];

      const projects = Array.isArray(cv.projects)
        ? cv.projects.filter((item) =>
            item.name || item.description
          )
        : [];

      const activities = Array.isArray(cv.activities)
        ? cv.activities.filter((item) =>
            item.name || item.description
          )
        : [];

      const certificates = Array.isArray(cv.certificates)
        ? cv.certificates.filter((item) => item.name)
        : [];

      doc = new PDFDocument({
        size: "A4",
        margins: {
          top: 42,
          bottom: 42,
          left: 48,
          right: 48,
        },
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

      doc.pipe(res);

      const font = (bold = false) =>
        bold ? "CV-Bold" : "CV-Regular";

      let mainY = topY;
      let sidebarY = topY;
      let currentPage = 0;

      // Her yeni sayfada aynı arka plan ve sütun düzeni.
      const drawPageBackground = () => {
        if (twoColumn) {
          doc
            .save()
            .rect(0, 0, sidebarWidth + margin + 12, pageHeight)
            .fill(theme.sidebar)
            .restore();
        }
      };

      doc.on("pageAdded", () => {
        currentPage++;
        drawPageBackground();
        mainY = topY;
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
          lineGap: 3,
        });

        if (
          !options.noPageBreak &&
          y + height > bottomY
        ) {
          doc.addPage();
          y = topY;

          doc
            .font(selectedFont)
            .fontSize(size)
            .fillColor(options.color || theme.text);
        }

        doc.text(text, x, y, {
          width,
          lineGap: 3,
          continued: false,
        });

        return y + height + (options.gap ?? 7);
      };

      const drawSection = (
        title,
        x,
        y,
        width,
        sidebar = false
      ) => {
        y = addText(
          clean(title).toLocaleUpperCase("tr-TR"),
          x,
          y,
          width,
          sizes.section,
          {
            bold: true,
            color: sidebar
              ? theme.sidebarText
              : theme.primary,
            gap: 6,
          }
        );

        doc
          .moveTo(x, y)
          .lineTo(x + width, y)
          .lineWidth(0.8)
          .strokeColor(
            sidebar ? theme.sidebarText : theme.accent
          )
          .stroke();

        return y + 12;
      };

      const drawEntry = (
        title,
        subtitle,
        description,
        x,
        y,
        width
      ) => {
        if (clean(title)) {
          y = addText(
            title,
            x,
            y,
            width,
            sizes.item,
            {
              bold: true,
              color: theme.text,
              gap: 3,
            }
          );
        }

        if (clean(subtitle)) {
          y = addText(
            subtitle,
            x,
            y,
            width,
            sizes.contact,
            {
              color: theme.muted,
              gap: 4,
            }
          );
        }

        if (clean(description)) {
          y = addText(
            description,
            x,
            y,
            width,
            sizes.body,
            {
              color: theme.text,
              gap: 10,
            }
          );
        }

        return y;
      };

      // --------------------------------------------------
      // İLK SAYFA ÜST ALANI
      // --------------------------------------------------

      if (twoColumn) {
        let photoY = topY;

        if (photoBuffer) {
          try {
            doc.image(photoBuffer, sidebarInnerX, photoY, {
              fit: [sidebarInnerWidth, 112],
              align: "center",
              valign: "center",
            });

            photoY += 124;
          } catch (imageError) {
            console.error("PDF fotoğraf hatası:", imageError.message);
          }
        }

        sidebarY = addText(
          fullName,
          sidebarInnerX,
          photoY,
          sidebarInnerWidth,
          sizes.name,
          {
            bold: true,
            color: theme.sidebarText,
            gap: 8,
            noPageBreak: true,
          }
        );

        sidebarY = addText(
          personal.headline,
          sidebarInnerX,
          sidebarY,
          sidebarInnerWidth,
          sizes.contact,
          {
            color: theme.sidebarText,
            gap: 18,
            noPageBreak: true,
          }
        );

        if (contactItems.length) {
          sidebarY = drawSection(
            "İletişim",
            sidebarInnerX,
            sidebarY,
            sidebarInnerWidth,
            true
          );

          contactItems.forEach((item) => {
            sidebarY = addText(
              item,
              sidebarInnerX,
              sidebarY,
              sidebarInnerWidth,
              sizes.contact,
              {
                color: theme.sidebarText,
                gap: 9,
                noPageBreak: true,
              }
            );
          });
        }

        if (student.school || student.department || student.grade) {
          sidebarY = drawSection(
            "Eğitim Bilgisi",
            sidebarInnerX,
            sidebarY + 8,
            sidebarInnerWidth,
            true
          );

          const studentDetails = [
            student.school,
            student.department,
            student.grade,
            student.expectedGraduation
              ? `Mezuniyet: ${student.expectedGraduation}`
              : "",
          ]
            .map((item) => clean(item))
            .filter(Boolean)
            .join("\n");

          sidebarY = addText(
            studentDetails,
            sidebarInnerX,
            sidebarY,
            sidebarInnerWidth,
            sizes.contact,
            {
              color: theme.sidebarText,
              gap: 8,
              noPageBreak: true,
            }
          );
        }

        if (skills.length) {
          sidebarY = drawSection(
            "Yetenekler",
            sidebarInnerX,
            sidebarY + 8,
            sidebarInnerWidth,
            true
          );

          skills.forEach((skill) => {
            sidebarY = addText(
              `• ${skill}`,
              sidebarInnerX,
              sidebarY,
              sidebarInnerWidth,
              sizes.contact,
              {
                color: theme.sidebarText,
                gap: 6,
                noPageBreak: true,
              }
            );
          });
        }

        if (languages.length) {
          sidebarY = drawSection(
            "Diller",
            sidebarInnerX,
            sidebarY + 8,
            sidebarInnerWidth,
            true
          );

          languages.forEach((item) => {
            sidebarY = addText(
              `${clean(item.name)}${item.level ? ` (${clean(item.level)})` : ""}`,
              sidebarInnerX,
              sidebarY,
              sidebarInnerWidth,
              sizes.contact,
              {
                color: theme.sidebarText,
                gap: 6,
                noPageBreak: true,
              }
            );
          });
        }

        if (template === "creative") {
          doc
            .rect(mainX - 8, 42, mainWidth + 8, 5)
            .fill(theme.accent);
        }
      } else {
        if (photoBuffer && template === "minimal") {
          try {
            doc.image(photoBuffer, pageWidth - margin - 90, 45, {
              fit: [90, 90],
            });
          } catch (imageError) {
            console.error("PDF fotoğraf hatası:", imageError.message);
          }
        }

        if (isClassic) {
          doc
            .moveTo(margin, 42)
            .lineTo(pageWidth - margin, 42)
            .lineWidth(2)
            .strokeColor(theme.accent)
            .stroke();
        }

        mainY = addText(
          fullName,
          margin,
          isClassic ? 58 : 45,
          usableWidth - (photoBuffer && template === "minimal" ? 105 : 0),
          sizes.name,
          {
            bold: true,
            color: theme.primary,
            gap: 5,
          }
        );

        mainY = addText(
          personal.headline,
          margin,
          mainY,
          usableWidth,
          sizes.headline,
          {
            color: theme.muted,
            gap: 8,
          }
        );

        mainY = addText(
          contactItems.join("  |  "),
          margin,
          mainY,
          usableWidth,
          sizes.contact,
          {
            color: theme.muted,
            gap: 18,
          }
        );

        if (isClassic) {
          doc
            .moveTo(margin, mainY)
            .lineTo(pageWidth - margin, mainY)
            .lineWidth(0.8)
            .strokeColor(theme.accent)
            .stroke();

          mainY += 14;
        }
      }

      // --------------------------------------------------
      // ANA SÜTUN BÖLÜMLERİ
      // --------------------------------------------------

      const drawMainSection = (title, callback) => {
        mainY = drawSection(
          title,
          mainX,
          mainY,
          mainWidth
        );

        mainY = callback(mainY);
        mainY += 4;
      };

      if (cv.mode === "student") {
        const studentInfo = [
          student.school,
          student.grade,
          student.department,
          student.expectedGraduation
            ? `Beklenen mezuniyet: ${clean(student.expectedGraduation)}`
            : "",
        ]
          .map((item) => clean(item))
          .filter(Boolean);

        if (!twoColumn && studentInfo.length) {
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
          template === "classic" ? "Hakkımda" : "Profil",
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

      if (experience.length) {
        drawMainSection("İş Deneyimi", (y) => {
          experience.forEach((item) => {
            y = drawEntry(
              [
                clean(item.role),
                clean(item.company),
              ].filter(Boolean).join(" — "),
              [
                clean(item.location),
                dateRange(item.start, item.end),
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

      if (education.length) {
        drawMainSection("Eğitim", (y) => {
          education.forEach((item) => {
            y = drawEntry(
              [
                clean(item.degree),
                clean(item.school),
              ].filter(Boolean).join(" — "),
              [
                clean(item.location),
                dateRange(item.start, item.end),
              ].filter(Boolean).join(" | "),
              "",
              mainX,
              y,
              mainWidth
            );
          });

          return y;
        });
      }

      if (projects.length) {
        drawMainSection("Projeler", (y) => {
          projects.forEach((item) => {
            y = drawEntry(
              item.name,
              [
                clean(item.role),
                clean(item.date),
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

      if (activities.length) {
        drawMainSection("Kulüp ve Etkinlikler", (y) => {
          activities.forEach((item) => {
            y = drawEntry(
              item.name,
              [
                clean(item.role),
                clean(item.date),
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

      if (certificates.length) {
        drawMainSection("Sertifikalar", (y) => {
          certificates.forEach((item) => {
            y = drawEntry(
              item.name,
              [
                clean(item.issuer),
                clean(item.date),
              ].filter(Boolean).join(" | "),
              "",
              mainX,
              y,
              mainWidth
            );
          });

          return y;
        });
      }

      if (!twoColumn && skills.length) {
        drawMainSection("Yetenekler", (y) =>
          addText(
            skills.join("  •  "),
            mainX,
            y,
            mainWidth,
            sizes.body
          )
        );
      }

      if (!twoColumn && languages.length) {
        drawMainSection("Diller", (y) =>
          addText(
            languages
              .map(
                (item) =>
                  `${clean(item.name)}${item.level ? ` (${clean(item.level)})` : ""}`
              )
              .join("  •  "),
            mainX,
            y,
            mainWidth,
            sizes.body
          )
        );
      }

      // --------------------------------------------------
      // SAYFA NUMARALARI
      // --------------------------------------------------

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
            margin,
            pageHeight - 30,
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
  }
);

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

  res.sendFile(
    path.join(distPath, "index.html"),
    (err) => {
      if (err) next(err);
    }
  );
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
