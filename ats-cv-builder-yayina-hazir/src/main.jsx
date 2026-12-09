
import React, { useMemo, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const initial = {
  personal: {
    fullName: "Ad Soyad",
    headline: "Hedef Pozisyon / Alan",
    email: "ornek@mail.com",
    phone: "+90 5xx xxx xx xx",
    city: "İstanbul, Türkiye",
    linkedin: "",
    website: "",
    summary: "Kendini, ilgi alanlarını ve kariyer hedefini 2–4 cümleyle anlat."
  },
  student: {
    school: "",
    grade: "",
    department: "",
    expectedGraduation: "",
    objective: "Eğitimim boyunca edindiğim bilgileri projelerde ve staj çalışmalarında kullanmayı hedefleyen, öğrenmeye açık bir öğrenciyim."
  },
  experience: [],
  education: [
    { degree: "Bölüm / Alan", school: "Okul adı", location: "Şehir", start: "2022", end: "2026" }
  ],
  projects: [
    { name: "Proje adı", role: "Görevin / kullandığın teknolojiler", date: "2026", description: "Projenin amacını, katkını ve sonucunu anlat." }
  ],
  activities: [],
  certificates: [],
  skills: ["İletişim", "Takım çalışması", "Problem çözme"],
  languages: [{ name: "İngilizce", level: "Orta" }]
};

const defaultFontSizes = {
  name: 26,
  headline: 15,
  section: 13,
  item: 12,
  body: 10,
  contact: 9
};

const blankExp = {
  role: "", company: "", location: "", start: "", end: "", description: ""
};

const blankEdu = {
  degree: "", school: "", location: "", start: "", end: ""
};

const blankProject = {
  name: "", role: "", date: "", description: ""
};

const blankActivity = {
  name: "", role: "", date: "", description: ""
};

const blankCertificate = {
  name: "", issuer: "", date: ""
};

async function improveWithAI(kind, text) {
  const response = await fetch("/api/ai/improve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, text })
  });

  if (!response.ok) {
    throw new Error("AI şu an yanıt veremedi. Biraz sonra tekrar dene.");
  }

  const data = await response.json();
  return data.text;
}

/* -------------------------------------------------
   ERİŞİM EKRANI
------------------------------------------------- */

function AccessGate({ children }) {
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    async function checkAccess() {
      try {
        const response = await fetch("/api/access/status");
        const data = await response.json();
        setAuthorized(data.authorized === true);
      } catch {
        setError("Sunucuya bağlanılamadı. Lütfen tekrar dene.");
      } finally {
        setLoading(false);
      }
    }

    checkAccess();
  }, []);

  async function login(e) {
    e.preventDefault();
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/access/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Kod geçersiz veya başka bir tarayıcıya bağlı."
        );
      }

      setAuthorized(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="access-screen">
        <div className="access-card">
          <div className="access-logo">C</div>
          <h2>CV Studio</h2>
          <p>Erişim kontrol ediliyor...</p>
        </div>
      </div>
    );
  }

  if (authorized) return children;

  return (
    <div className="access-screen">
      <form className="access-card" onSubmit={login}>
        <div className="access-logo">C</div>
        <span className="eyebrow">CV STUDIO</span>
        <h1>Erişim kodunu gir</h1>
        <p>
          CV Studio'yu kullanmak için sana verilen erişim kodunu yaz.
        </p>

        <input
          className="access-input"
          value={code}
          onChange={e => setCode(e.target.value.toUpperCase())}
          placeholder="12 HANELİ ERİŞİM KODU"
          maxLength={12}
          autoComplete="off"
          required
        />

        {error && <div className="access-error">{error}</div>}

        <button
          className="primary access-submit"
          type="submit"
          disabled={busy || code.trim().length !== 12}
        >
          {busy ? "Kontrol ediliyor..." : "Giriş yap"}
        </button>

        <small>Bu kod yalnızca bir tarayıcıda kullanılabilir.</small>
      </form>
    </div>
  );
}

/* -------------------------------------------------
   YÖNETİCİ PANELİ
------------------------------------------------- */

function AdminPanel() {
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [codes, setCodes] = useState([]);
  const [newCodes, setNewCodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function adminRequest(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": password,
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || data.message || "İşlem başarısız oldu."
      );
    }

    return data;
  }

  async function loadCodes() {
    setLoading(true);
    setError("");

    try {
      const data = await adminRequest("/api/admin/codes");
      setCodes(Array.isArray(data) ? data : data.codes || []);
      setAuthenticated(true);
    } catch (err) {
      setError(err.message);
      setAuthenticated(false);
    } finally {
      setLoading(false);
    }
  }

  async function login(e) {
    e.preventDefault();
    await loadCodes();
  }

  async function generateCodes() {
    if (!window.confirm("50 yeni erişim kodu oluşturulsun mu?")) return;

    setLoading(true);
    setError("");
    setMessage("");
    setNewCodes([]);

    try {
      const data = await adminRequest("/api/admin/codes/generate", {
        method: "POST",
        body: JSON.stringify({})
      });

      const generated = Array.isArray(data)
        ? data
        : data.codes || [];

      setNewCodes(generated);
      setMessage(`${generated.length} yeni kod oluşturuldu.`);
      await loadCodes();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function codeAction(id, action) {
    const question = action === "revoke"
      ? "Bu erişim kodunu iptal etmek istiyor musun?"
      : "Bu kodun tarayıcı bağlantısını sıfırlamak istiyor musun?";

    if (!window.confirm(question)) return;

    setLoading(true);
    setError("");
    setMessage("");

    try {
      await adminRequest(`/api/admin/codes/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({})
      });

      setMessage(
        action === "revoke"
          ? "Kod iptal edildi."
          : "Tarayıcı bağlantısı sıfırlandı."
      );

      await loadCodes();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function copyCodes() {
    const text = newCodes
      .map(item => typeof item === "string" ? item : item.code)
      .filter(Boolean)
      .join("\n");

    if (!text) {
      setError("Kopyalanacak kod bulunamadı.");
      return;
    }

    navigator.clipboard.writeText(text)
      .then(() => setMessage("Kodlar panoya kopyalandı."))
      .catch(() => setError("Kopyalama başarısız oldu."));
  }

  if (!authenticated) {
    return (
      <div className="access-screen">
        <form className="access-card" onSubmit={login}>
          <div className="access-logo">C</div>
          <span className="eyebrow">CV STUDIO YÖNETİM</span>
          <h1>Yönetici girişi</h1>
          <p>Yönetim paneline erişmek için şifreni gir.</p>

          <input
            className="access-input"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Yönetici şifresi"
            autoComplete="current-password"
            required
          />

          {error && <div className="access-error">{error}</div>}

          <button
            className="primary access-submit"
            type="submit"
            disabled={loading || !password}
          >
            {loading ? "Kontrol ediliyor..." : "Yönetici girişi"}
          </button>

          <a className="admin-back" href="/">
            ← CV Studio'ya dön
          </a>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-screen">
      <header className="admin-header">
        <div>
          <span className="eyebrow">CV STUDIO</span>
          <h1>Yönetim paneli</h1>
          <p>Erişim kodlarını buradan yönetebilirsin.</p>
        </div>
        <a className="admin-back" href="/">CV Studio'ya dön</a>
      </header>

      <main className="admin-content">
        <section className="admin-card">
          <h2>Erişim kodları</h2>
          <p>Her işlemde 50 yeni kod oluşturabilirsin.</p>

          <button
            className="primary"
            onClick={generateCodes}
            disabled={loading}
          >
            {loading ? "İşleniyor..." : "＋ 50 yeni kod oluştur"}
          </button>

          {message && <div className="admin-success">{message}</div>}
          {error && <div className="access-error">{error}</div>}

          {newCodes.length > 0 && (
            <div className="generated-codes">
              <div className="admin-list-head">
                <div>
                  <b>Yeni oluşturulan kodlar</b>
                  <p>
                    Kodları şimdi kaydet. Daha sonra açık hâlleri gösterilmez.
                  </p>
                </div>
                <button className="remove" onClick={copyCodes}>
                  Kodları kopyala
                </button>
              </div>

              <div className="code-grid">
                {newCodes.map((item, index) => (
                  <code key={index}>
                    {typeof item === "string" ? item : item.code}
                  </code>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="admin-card">
          <div className="admin-list-head">
            <div>
              <h2>Kayıtlı kodlar</h2>
              <p>Toplam kayıt: {codes.length}</p>
            </div>
            <button
              className="remove"
              onClick={loadCodes}
              disabled={loading}
            >
              Yenile
            </button>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Durum</th>
                  <th>Tarayıcı</th>
                  <th>Oluşturulma</th>
                  <th>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {codes.map(item => (
                  <tr key={item.id}>
                    <td>
                      <span className={
                        item.is_active
                          ? "admin-status active"
                          : "admin-status inactive"
                      }>
                        {item.is_active ? "Aktif" : "İptal"}
                      </span>
                    </td>
                    <td>{item.is_bound ? "Bağlandı" : "Kullanılmadı"}</td>
                    <td>
                      {item.created_at
                        ? new Date(item.created_at).toLocaleDateString("tr-TR")
                        : "—"}
                    </td>
                    <td>
                      <div className="admin-actions">
                        {item.is_active && (
                          <>
                            <button
                              className="remove"
                              onClick={() => codeAction(item.id, "reset")}
                              disabled={loading}
                            >
                              Bağlantıyı sıfırla
                            </button>
                            <button
                              className="remove danger"
                              onClick={() => codeAction(item.id, "revoke")}
                              disabled={loading}
                            >
                              İptal et
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {codes.length === 0 && (
                  <tr>
                    <td colSpan="4">Henüz kod oluşturulmamış.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

/* -------------------------------------------------
   FORM ALANLARI VE CV
------------------------------------------------- */

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  type = "text",
  aiKind
}) {
  const [loading, setLoading] = useState(false);
  const C = multiline ? "textarea" : "input";

  async function improve() {
    setLoading(true);

    try {
      const improved = await improveWithAI(aiKind, value);
      onChange(improved);
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <label className="field">
      <span>{label}</span>
      <C
        type={type}
        value={value ?? ""}
        placeholder={placeholder || ""}
        onChange={e => onChange(e.target.value)}
      />
      {aiKind && (
        <button
          type="button"
          className="ai-btn"
          onClick={improve}
          disabled={loading || !value}
          style={{
            marginTop: 6,
            alignSelf: "flex-start",
            padding: "6px 12px",
            fontSize: 12,
            fontWeight: 600,
            border: "1px solid #c7d2fe",
            borderRadius: 8,
            background: "#eef2ff",
            color: "#3730a3",
            cursor: loading || !value ? "not-allowed" : "pointer",
            opacity: loading || !value ? 0.6 : 1
          }}
        >
          {loading ? "Yazılıyor…" : "✨ AI ile iyileştir"}
        </button>
      )}
    </label>
  );
}

function SectionTitle({ children, hint }) {
  return (
    <div className="section-title">
      <div>
        <h2>{children}</h2>
        {hint && <p>{hint}</p>}
      </div>
    </div>
  );
}

function calculateATS(cv, mode) {
  const p = cv.personal;

  const checks = [
    [!!p.fullName && p.fullName !== "Ad Soyad", 10],
    [!!p.email && p.email !== "ornek@mail.com" && p.email.includes("@"), 10],
    [!!p.phone && !p.phone.includes("xxx"), 5],
    [!!p.headline && p.headline !== "Hedef Pozisyon / Alan", 10],
    [!!p.summary && !p.summary.startsWith("Kendini,"), 10],
    [cv.education.some(x => x.school && x.school !== "Okul adı"), 15],
    [cv.skills.some(x => !["İletişim", "Takım çalışması", "Problem çözme"].includes(x)), 10],
    [cv.projects.some(x => x.name && x.name !== "Proje adı"), 10],
    [cv.experience.some(x => x.role || x.company), 10],
    [cv.languages.some(x => x.name), 5],
    [mode !== "student" || !!cv.student.school, 5]
  ];

  return checks.reduce(
    (total, [valid, points]) => total + (valid ? points : 0),
    0
  );
}

function App() {
  const [cv, setCv] = useState(initial);
  const [mode, setMode] = useState("student");
  const [tab, setTab] = useState("personal");
  const [busy, setBusy] = useState(false);
  const [fontSizes, setFontSizes] = useState(defaultFontSizes);
  const [skillsText, setSkillsText] = useState(initial.skills.join(", "));

  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      content: "Merhaba! CV hazırlama konusunda sana yardımcı olabilirim. CV düzenleme, staj başvurusu, profil özeti veya yetenekler hakkında bana soru sorabilirsin."
    }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  const atsScore = useMemo(
    () => calculateATS(cv, mode),
    [cv, mode]
  );

  const getSize = key => {
    const value = Number(fontSizes[key]);

    if (!Number.isFinite(value) || value < 8 || value > 30) {
      return defaultFontSizes[key];
    }

    return value;
  };

  const changeFontSize = (key, value) => {
    if (value === "") {
      setFontSizes(old => ({ ...old, [key]: "" }));
      return;
    }

    const number = Number(value);
    if (!Number.isFinite(number)) return;

    setFontSizes(old => ({
      ...old,
      [key]: Math.min(30, Math.max(8, number))
    }));
  };

  const resetFontSizes = () => {
    setFontSizes({ ...defaultFontSizes });
  };

  const updatePersonal = (key, value) =>
    setCv(v => ({
      ...v,
      personal: { ...v.personal, [key]: value }
    }));

  const updateStudent = (key, value) =>
    setCv(v => ({
      ...v,
      student: { ...v.student, [key]: value }
    }));

  const updateList = (key, index, field, value) =>
    setCv(v => ({
      ...v,
      [key]: v[key].map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    }));

  const addItem = (key, item) =>
    setCv(v => ({
      ...v,
      [key]: [...v[key], item]
    }));

  const removeItem = (key, index) =>
    setCv(v => ({
      ...v,
      [key]: v[key].filter((_, i) => i !== index)
    }));

  function changeSkills(value) {
    setSkillsText(value);
    setCv(old => ({
      ...old,
      skills: value.split(",").map(s => s.trim()).filter(Boolean)
    }));
  }

  async function sendChat() {
    const message = chatInput.trim();
    if (!message || chatBusy) return;

    const updatedMessages = [
      ...chatMessages,
      { role: "user", content: message }
    ];

    setChatMessages(updatedMessages);
    setChatInput("");
    setChatBusy(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages
            .slice(-10)
            .map(({ role, content }) => ({ role, content }))
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || "AI yanıt veremedi.");
      }

      setChatMessages(old => [
        ...old,
        {
          role: "assistant",
          content: data.text || "Şu anda yanıt oluşturulamadı."
        }
      ]);
    } catch (error) {
      setChatMessages(old => [
        ...old,
        {
          role: "assistant",
          content: `Bir hata oluştu: ${error.message}`
        }
      ]);
    } finally {
      setChatBusy(false);
    }
  }

  const tabs = mode === "student"
    ? [
        ["personal", "Öğrenci profili"],
        ["education", "Eğitim"],
        ["projects", "Projeler"],
        ["activities", "Aktiviteler"],
        ["skills", "Yetenekler"],
        ["experience", "Staj / Deneyim"]
      ]
    : [
        ["personal", "Kişisel bilgiler"],
        ["experience", "Deneyim"],
        ["education", "Eğitim"],
        ["skills", "Yetenekler"]
      ];

  function changeMode(next) {
    setMode(next);
    setTab("personal");
  }

  async function downloadPDF() {
    setBusy(true);

    try {
      const pdfFontSizes = {
        name: getSize("name"),
        headline: getSize("headline"),
        section: getSize("section"),
        item: getSize("item"),
        body: getSize("body"),
        contact: getSize("contact")
      };

      const response = await fetch("/api/cv/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...cv,
          mode,
          fontSizes: pdfFontSizes
        })
      });

      if (!response.ok) {
        throw new Error("PDF oluşturulamadı.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");

      a.href = url;
      a.download = mode === "student"
        ? "ogrenci-cv.pdf"
        : "ats-uyumlu-cv.pdf";

      document.body.appendChild(a);
      a.click();
      a.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      alert(e.message + " Sunucunun çalıştığından emin olun.");
    } finally {
      setBusy(false);
    }
  }

  const itemEditor = (key, items, fields, blank, title, addLabel) => (
    <>
      {items.map((x, i) => (
        <div className="entry" key={i}>
          <div className="entry-head">
            <b>{title} {i + 1}</b>
            <button
              className="remove"
              onClick={() => removeItem(key, i)}
            >
              Kaldır
            </button>
          </div>

          <div className="form-grid">
            {fields.map(f => (
              <div className={f.full ? "full" : ""} key={f.key}>
                <Field
                  label={f.label}
                  value={x[f.key]}
                  multiline={!!f.multiline}
                  onChange={v => updateList(key, i, f.key, v)}
                  placeholder={f.placeholder}
                  aiKind={f.aiKind}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <button
        className="add-button"
        onClick={() => addItem(key, { ...blank })}
      >
        ＋ {addLabel}
      </button>
    </>
  );

  const previewStyle = {
    "--cv-name-size": `${getSize("name")}pt`,
    "--cv-headline-size": `${getSize("headline")}pt`,
    "--cv-section-size": `${getSize("section")}pt`,
    "--cv-item-size": `${getSize("item")}pt`,
    "--cv-body-size": `${getSize("body")}pt`,
    "--cv-contact-size": `${getSize("contact")}pt`
  };

  const fontControls = [
    ["name", "Ad soyad"],
    ["headline", "Meslek / Pozisyon başlığı"],
    ["section", "Bölüm başlıkları"],
    ["item", "Okul / Şirket / Proje isimleri"],
    ["body", "Normal açıklamalar"],
    ["contact", "İletişim ve küçük bilgiler"]
  ];

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark">C</span> cv<span>studio</span>
        </a>

        <div className="top-actions">
          <span className="secure">
            <i /> Otomatik önizleme
          </span>
          <button
            className="primary"
            onClick={downloadPDF}
            disabled={busy}
          >
            {busy ? "Hazırlanıyor…" : "↓ PDF indir"}
          </button>
        </div>
      </header>

      <main className="workspace">
        <div className="intro">
          <div>
            <div className="eyebrow">KARİYERİNİ BİR ADIM ÖNE TAŞI</div>
            <h1>
              {mode === "student"
                ? "Öğrenci CV’ni oluştur."
                : "Profesyonel CV’ni oluştur."}
            </h1>
            <p>
              {mode === "student"
                ? "İş deneyimin olmasa da eğitimini, projelerini ve becerilerini öne çıkar."
                : "Sade, okunabilir ve ATS sistemleri için optimize edilmiş özgeçmişini hazırla."}
            </p>
          </div>

          <div className="progress">
            <span>CV bölümleri</span>
            <strong>{tabs.length} bölüm</strong>
            <div className="progress-track">
              <i
                style={{
                  width: `${
                    (tabs.findIndex(t => t[0] === tab) + 1) /
                    tabs.length * 100
                  }%`
                }}
              />
            </div>
          </div>
        </div>

        <div className="mode-switch">
          <span>CV türü</span>
          <button
            className={mode === "student" ? "mode-option selected" : "mode-option"}
            onClick={() => changeMode("student")}
          >
            🎓 Öğrenci CV’si
          </button>
          <button
            className={mode === "general" ? "mode-option selected" : "mode-option"}
            onClick={() => changeMode("general")}
          >
            💼 Genel CV
          </button>
        </div>

        <div className="columns">
          <section className="editor panel">
            <div className="panel-head">
              <div>
                <span className="eyebrow">DÜZENLEYİCİ</span>
                <h2>Bilgilerini gir</h2>
              </div>
              <span className="step">
                {tabs.findIndex(t => t[0] === tab) + 1} / {tabs.length}
              </span>
            </div>

            <nav className="tabs">
              {tabs.map(([id, name], i) => (
                <button
                  key={id}
                  className={tab === id ? "tab active" : "tab"}
                  onClick={() => setTab(id)}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {name}
                </button>
              ))}
            </nav>

            <div className="form-content">
              {tab === "personal" && (
                <>
                  <SectionTitle
                    hint={
                      mode === "student"
                        ? "İş tecrübesinden çok eğitimini, hedefini ve iletişim bilgilerini öne çıkar."
                        : "İşe alım uzmanlarının sana ulaşmasını sağlayacak temel bilgiler."
                    }
                  >
                    {mode === "student" ? "Öğrenci profili" : "Kişisel bilgiler"}
                  </SectionTitle>

                  <div className="form-grid">
                    <Field label="Ad soyad" value={cv.personal.fullName} onChange={v => updatePersonal("fullName", v)} />
                    <Field label="Hedef pozisyon / alan" value={cv.personal.headline} onChange={v => updatePersonal("headline", v)} />
                    <Field label="E-posta" type="email" value={cv.personal.email} onChange={v => updatePersonal("email", v)} />
                    <Field label="Telefon" value={cv.personal.phone} onChange={v => updatePersonal("phone", v)} />
                    <Field label="Şehir" value={cv.personal.city} onChange={v => updatePersonal("city", v)} />
                    <Field label="LinkedIn" value={cv.personal.linkedin} onChange={v => updatePersonal("linkedin", v)} />
                    <Field label="Portföy / Web sitesi" value={cv.personal.website} onChange={v => updatePersonal("website", v)} />

                    {mode === "student" && (
                      <>
                        <Field label="Okul adı" value={cv.student.school} onChange={v => updateStudent("school", v)} />
                        <Field label="Sınıf / Sınıf seviyesi" value={cv.student.grade} onChange={v => updateStudent("grade", v)} />
                        <Field label="Alan / Bölüm" value={cv.student.department} onChange={v => updateStudent("department", v)} />
                        <Field label="Beklenen mezuniyet" value={cv.student.expectedGraduation} onChange={v => updateStudent("expectedGraduation", v)} />
                        <div className="full">
                          <Field label="Kariyer hedefi / Öğrenci özeti" multiline aiKind="summary" value={cv.student.objective} onChange={v => updateStudent("objective", v)} />
                        </div>
                      </>
                    )}

                    <div className="full">
                      <Field
                        label={mode === "student" ? "Kısa profil (isteğe bağlı)" : "Profesyonel özet"}
                        multiline
                        aiKind="summary"
                        value={cv.personal.summary}
                        onChange={v => updatePersonal("summary", v)}
                      />
                    </div>
                  </div>
                </>
              )}

              {tab === "experience" && (
                <>
                  <SectionTitle hint="Staj, yaz işi ve gönüllü deneyimler de eklenebilir.">
                    {mode === "student" ? "Staj ve iş deneyimi (isteğe bağlı)" : "İş deneyimi"}
                  </SectionTitle>
                  {itemEditor("experience", cv.experience, [
                    { key: "role", label: "Pozisyon" },
                    { key: "company", label: "Şirket / Kurum" },
                    { key: "location", label: "Konum" },
                    { key: "start", label: "Başlangıç" },
                    { key: "end", label: "Bitiş" },
                    { key: "description", label: "Görevler ve katkılar", full: true, multiline: true, aiKind: "bullet" }
                  ], blankExp, "Deneyim", "Deneyim ekle")}
                </>
              )}

              {tab === "education" && (
                <>
                  <SectionTitle hint="Devam ettiğin eğitimi ve tamamladığın diğer eğitimleri ekle.">
                    Eğitim bilgileri
                  </SectionTitle>
                  {itemEditor("education", cv.education, [
                    { key: "degree", label: "Bölüm / Derece" },
                    { key: "school", label: "Okul" },
                    { key: "location", label: "Konum" },
                    { key: "start", label: "Başlangıç" },
                    { key: "end", label: "Bitiş / Beklenen mezuniyet" }
                  ], blankEdu, "Eğitim", "Eğitim ekle")}
                </>
              )}

              {tab === "projects" && (
                <>
                  <SectionTitle hint="Okul ödevleri, kişisel çalışmalar, yazılım veya tasarım projeleri olabilir.">
                    Projeler
                  </SectionTitle>
                  {itemEditor("projects", cv.projects, [
                    { key: "name", label: "Proje adı" },
                    { key: "role", label: "Rolün / Kullanılan araçlar" },
                    { key: "date", label: "Tarih" },
                    { key: "description", label: "Proje açıklaması ve katkın", full: true, multiline: true, aiKind: "bullet" }
                  ], blankProject, "Proje", "Proje ekle")}
                </>
              )}

              {tab === "activities" && (
                <>
                  <SectionTitle hint="Kulüpler, yarışmalar, gönüllülük, okul takımları ve sosyal sorumluluk çalışmaları.">
                    Kulüp ve etkinlikler
                  </SectionTitle>
                  {itemEditor("activities", cv.activities, [
                    { key: "name", label: "Kulüp / Etkinlik" },
                    { key: "role", label: "Görev / Sorumluluk" },
                    { key: "date", label: "Tarih" },
                    { key: "description", label: "Açıklama", full: true, multiline: true, aiKind: "bullet" }
                  ], blankActivity, "Etkinlik", "Aktivite ekle")}

                  <div className="entry" style={{ marginTop: 16 }}>
                    <div className="entry-head"><b>Sertifikalar</b></div>
                    {itemEditor("certificates", cv.certificates, [
                      { key: "name", label: "Sertifika adı" },
                      { key: "issuer", label: "Veren kurum" },
                      { key: "date", label: "Tarih" }
                    ], blankCertificate, "Sertifika", "Sertifika ekle")}
                  </div>
                </>
              )}

              {tab === "skills" && (
                <>
                  <SectionTitle hint="İlgili teknik ve kişisel yeteneklerini virgülle ayırarak yaz.">
                    Yetenekler ve diller
                  </SectionTitle>

                  <Field
                    label="Yetenekler"
                    multiline
                    value={skillsText}
                    onChange={changeSkills}
                    placeholder="Örn. Excel, Python, iletişim"
                  />

                  <div className="entry" style={{ marginTop: 18 }}>
                    <div className="entry-head"><b>Yabancı diller</b></div>
                    {cv.languages.map((x, i) => (
                      <div className="form-grid language-row" key={i}>
                        <Field label="Dil" value={x.name} onChange={v => updateList("languages", i, "name", v)} />
                        <Field label="Seviye" value={x.level} onChange={v => updateList("languages", i, "level", v)} />
                        <button className="remove" onClick={() => removeItem("languages", i)}>Kaldır</button>
                      </div>
                    ))}
                    <button className="add-button" onClick={() => addItem("languages", { name: "", level: "" })}>
                      ＋ Dil ekle
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="editor-footer">
              <span><i className="check">✓</i> Değişiklikler anında önizlenir</span>
              <button
                className="next"
                onClick={() => {
                  const index = tabs.findIndex(x => x[0] === tab);
                  setTab(tabs[(index + 1) % tabs.length][0]);
                }}
              >
                Sonraki bölüm →
              </button>
            </div>
          </section>

          <section className="preview-area">
            <div className="preview-head">
              <div>
                <span className="eyebrow">CANLI ÖNİZLEME</span>
                <h2>CV görünümü</h2>
              </div>
              <span className="ats-pill"><i /> ATS: {atsScore}/100</span>
            </div>

            <div className="entry" style={{ marginBottom: 18 }}>
              <div className="entry-head">
                <div>
                  <b>Yazı boyutlarını düzenle</b>
                  <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
                    Her yazı grubunun puntosunu ayrı ayrı belirle.
                  </p>
                </div>
                <button className="remove" onClick={resetFontSizes}>Varsayılana dön</button>
              </div>
              <div className="form-grid">
                {fontControls.map(([key, label]) => (
                  <Field
                    key={key}
                    label={`${label} (8–30 pt)`}
                    type="number"
                    value={fontSizes[key]}
                    onChange={value => changeFontSize(key, value)}
                  />
                ))}
              </div>
            </div>

            <div className="paper-wrap">
              <article className="paper" style={previewStyle}>
                <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                {cv.personal.headline && <div className="cv-headline">{cv.personal.headline}</div>}
                <div className="cv-contact">
                  {[cv.personal.email, cv.personal.phone, cv.personal.city, cv.personal.linkedin, cv.personal.website].filter(Boolean).join(" | ")}
                </div>

                {mode === "student" && (
                  (cv.student.school || cv.student.department || cv.student.objective) && (
                    <section className="cv-section">
                      <h3>ÖĞRENCİ PROFİLİ</h3>
                      <p>
                        {[
                          cv.student.school,
                          cv.student.grade,
                          cv.student.department,
                          cv.student.expectedGraduation && `Beklenen mezuniyet: ${cv.student.expectedGraduation}`
                        ].filter(Boolean).join(" | ")}
                      </p>
                      {cv.student.objective && <p>{cv.student.objective}</p>}
                    </section>
                  )
                )}

                {cv.personal.summary && (
                  <section className="cv-section">
                    <h3>{mode === "student" ? "KISA PROFİL" : "PROFİL"}</h3>
                    <p>{cv.personal.summary}</p>
                  </section>
                )}

                {cv.education.some(x => x.school || x.degree) && (
                  <section className="cv-section">
                    <h3>EĞİTİM</h3>
                    {cv.education.map((x, i) => (
                      <div className="cv-item" key={i}>
                        <b>{x.degree}{x.school ? ` — ${x.school}` : ""}</b>
                        <div className="cv-meta">
                          {[x.location, [x.start, x.end].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")}
                        </div>
                      </div>
                    ))}
                  </section>
                )}

                {cv.projects.some(x => x.name || x.description) && (
                  <section className="cv-section">
                    <h3>PROJELER</h3>
                    {cv.projects.map((x, i) => (
                      <div className="cv-item" key={i}>
                        <b>{x.name}</b>
                        <div className="cv-meta">{[x.role, x.date].filter(Boolean).join(" | ")}</div>
                        <p>{x.description}</p>
                      </div>
                    ))}
                  </section>
                )}

                {cv.activities.some(x => x.name || x.description) && (
                  <section className="cv-section">
                    <h3>KULÜP VE ETKİNLİKLER</h3>
                    {cv.activities.map((x, i) => (
                      <div className="cv-item" key={i}>
                        <b>{x.name}</b>
                        <div className="cv-meta">{[x.role, x.date].filter(Boolean).join(" | ")}</div>
                        <p>{x.description}</p>
                      </div>
                    ))}
                  </section>
                )}

                {cv.certificates.some(x => x.name) && (
                  <section className="cv-section">
                    <h3>SERTİFİKALAR</h3>
                    {cv.certificates.map((x, i) => (
                      <div className="cv-item" key={i}>
                        <b>{x.name}</b>
                        <div className="cv-meta">{[x.issuer, x.date].filter(Boolean).join(" | ")}</div>
                      </div>
                    ))}
                  </section>
                )}

                {cv.experience.some(x => x.role || x.company) && (
                  <section className="cv-section">
                    <h3>{mode === "student" ? "STAJ VE DENEYİM" : "İŞ DENEYİMİ"}</h3>
                    {cv.experience.map((x, i) => (
                      <div className="cv-item" key={i}>
                        <b>{x.role}{x.company ? ` — ${x.company}` : ""}</b>
                        <div className="cv-meta">
                          {[x.location, [x.start, x.end].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")}
                        </div>
                        <p>{x.description}</p>
                      </div>
                    ))}
                  </section>
                )}

                {cv.skills.length > 0 && (
                  <section className="cv-section">
                    <h3>YETENEKLER</h3>
                    <p>{cv.skills.join(" • ")}</p>
                  </section>
                )}

                {cv.languages.some(x => x.name) && (
                  <section className="cv-section">
                    <h3>DİLLER</h3>
                    <p>
                      {cv.languages.filter(x => x.name).map(x =>
                        `${x.name}${x.level ? ` (${x.level})` : ""}`
                      ).join(" • ")}
                    </p>
                  </section>
                )}
              </article>
            </div>

            <div className="preview-note">
              <span>ⓘ</span>
              <p>
                Tek sütunlu düzen, standart başlıklar ve metin tabanlı içerik kullanılır.
                Fotoğraf, ikon ve tablo içermez.
              </p>
            </div>
          </section>
        </div>

        <section className="ai-chat panel">
          <div className="ai-chat-header">
            <div>
              <span className="eyebrow">YAPAY ZEKA ASİSTANI</span>
              <h2>CV Asistanı</h2>
              <p>CV hazırlama ve kariyer sorularını konuş.</p>
            </div>
            <span className="ai-status"><i /> AI hazır</span>
          </div>

          <div className="ai-chat-messages">
            {chatMessages.map((message, index) => (
              <div
                key={index}
                className={`ai-message ${message.role === "user" ? "user-message" : "assistant-message"}`}
              >
                <span className="message-author">
                  {message.role === "user" ? "Sen" : "CV Asistanı"}
                </span>
                <p>{message.content}</p>
              </div>
            ))}

            {chatBusy && (
              <div className="ai-message assistant-message">
                <span className="message-author">CV Asistanı</span>
                <p className="typing">Yanıt hazırlanıyor…</p>
              </div>
            )}
          </div>

          <form
            className="ai-chat-form"
            onSubmit={e => {
              e.preventDefault();
              sendChat();
            }}
          >
            <textarea
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendChat();
                }
              }}
              placeholder="Örneğin: Öğrenci CV'mde hangi yetenekleri öne çıkarmalıyım?"
              rows={2}
              disabled={chatBusy}
            />
            <button className="primary ai-send" type="submit" disabled={chatBusy || !chatInput.trim()}>
              {chatBusy ? "Gönderiliyor…" : "Gönder ↑"}
            </button>
          </form>
          <div className="ai-chat-hint">
            Enter ile gönder, Shift + Enter ile yeni satır oluştur.
          </div>
        </section>

        <footer className="site-footer">
          <span>CV Studio</span>
          <span>Basit. Profesyonel. ATS dostu.</span>
          <span className="founder">Kurucu: Yağız</span>
        </footer>
      </main>
    </div>
  );
}

/* -------------------------------------------------
   TEK DOSYALIK YÖNLENDİRME
------------------------------------------------- */

function AppRouter() {
  const isAdmin =
    window.location.pathname.replace(/\/+$/, "") === "/admin";

  return (
    <>
      <style>{`
        .access-screen {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          background: #f5f7fa;
        }
        .access-card {
          width: 100%;
          max-width: 420px;
          padding: 36px;
          background: white;
          border: 1px solid #e5eaf1;
          border-radius: 20px;
          box-shadow: 0 15px 45px rgba(15,23,42,.07);
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .access-logo {
          width: 46px;
          height: 46px;
          display: grid;
          place-items: center;
          background: #202938;
          color: white;
          border-radius: 13px;
          font-size: 24px;
          font-weight: 800;
        }
        .access-card h1 {
          margin: 0;
          color: #202938;
          font-size: 26px;
        }
        .access-card p {
          margin: 0;
          color: #64748b;
          line-height: 1.6;
        }
        .access-input {
          width: 100%;
          min-height: 48px;
          padding: 12px 14px;
          border: 1px solid #cbd5e1;
          border-radius: 10px;
          outline: none;
          font: inherit;
          letter-spacing: 1px;
          box-sizing: border-box;
        }
        .access-input:focus {
          border-color: #6366f1;
          box-shadow: 0 0 0 3px rgba(99,102,241,.12);
        }
        .access-submit {
          width: 100%;
          min-height: 46px;
        }
        .access-card small {
          color: #94a3b8;
          text-align: center;
        }
        .access-error {
          padding: 11px 13px;
          background: #fef2f2;
          color: #b91c1c;
          border: 1px solid #fecaca;
          border-radius: 9px;
          font-size: 13px;
        }
        .admin-back {
          color: #4f46e5;
          text-decoration: none;
          font-size: 13px;
          font-weight: 600;
        }
        .admin-screen {
          min-height: 100vh;
          padding: 36px 5%;
          background: #f5f7fa;
          color: #202938;
        }
        .admin-header {
          max-width: 1100px;
          margin: 0 auto 28px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 20px;
        }
        .admin-header h1 {
          margin: 7px 0;
          font-size: 30px;
        }
        .admin-header p, .admin-card p {
          color: #64748b;
          font-size: 14px;
        }
        .admin-content {
          max-width: 1100px;
          margin: auto;
          display: grid;
          gap: 20px;
        }
        .admin-card {
          background: white;
          border: 1px solid #e5eaf1;
          border-radius: 16px;
          padding: 24px;
          overflow: hidden;
        }
        .admin-card h2 {
          margin-top: 0;
        }
        .admin-success {
          margin-top: 14px;
          padding: 12px;
          background: #ecfdf5;
          color: #047857;
          border-radius: 8px;
          font-size: 13px;
        }
        .admin-list-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 16px;
        }
        .admin-list-head p {
          margin-bottom: 0;
        }
        .generated-codes {
          margin-top: 22px;
          padding-top: 18px;
          border-top: 1px solid #e5eaf1;
        }
        .code-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill,minmax(145px,1fr));
          gap: 9px;
          margin-top: 14px;
        }
        .code-grid code {
          padding: 10px;
          background: #f1f5f9;
          border-radius: 7px;
          text-align: center;
          font-size: 13px;
          color: #202938;
        }
        .admin-table-wrap {
          width: 100%;
          overflow-x: auto;
        }
        .admin-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 13px;
        }
        .admin-table th, .admin-table td {
          padding: 13px 10px;
          border-bottom: 1px solid #e5eaf1;
          white-space: nowrap;
        }
        .admin-table th {
          color: #64748b;
          font-weight: 600;
        }
        .admin-status {
          display: inline-block;
          padding: 5px 9px;
          border-radius: 20px;
          font-size: 12px;
        }
        .admin-status.active {
          background: #dcfce7;
          color: #166534;
        }
        .admin-status.inactive {
          background: #fee2e2;
          color: #991b1b;
        }
        .admin-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
        }
        .danger {
          color: #b91c1c !important;
        }
        @media(max-width:600px) {
          .admin-screen { padding: 22px 14px; }
          .admin-header { align-items: flex-start; flex-direction: column; }
          .admin-card { padding: 17px; }
          .access-card { padding: 25px; }
          .admin-list-head { align-items: flex-start; flex-direction: column; }
        }
      `}</style>

      {isAdmin ? (
        <AdminPanel />
      ) : (
        <AccessGate>
          <App />
        </AccessGate>
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(<AppRouter />);
