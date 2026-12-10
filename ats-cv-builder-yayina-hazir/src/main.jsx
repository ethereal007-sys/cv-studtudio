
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

const templates = [
  { id: "modern", name: "Modern", description: "Fotoğraflı, sol panelli", symbol: "◈" },
  { id: "minimal", name: "Minimal", description: "Sade ve ferah", symbol: "○" },
  { id: "classic", name: "Klasik", description: "Geleneksel ve ciddi", symbol: "▤" },
  { id: "creative", name: "Yaratıcı", description: "Renkli ve özgün", symbol: "✳" },
  { id: "corporate", name: "Kurumsal", description: "Profesyonel, iki sütunlu", symbol: "▦" }
];

const blankExp = { role: "", company: "", location: "", start: "", end: "", description: "" };
const blankEdu = { degree: "", school: "", location: "", start: "", end: "" };
const blankProject = { name: "", role: "", date: "", description: "" };
const blankActivity = { name: "", role: "", date: "", description: "" };
const blankCertificate = { name: "", issuer: "", date: "" };

async function improveWithAI(kind, text) {
  const response = await fetch("/api/ai/improve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, text })
  });
  if (!response.ok) throw new Error("Şu anda yanıt alınamadı. Biraz sonra tekrar dene.");
  const data = await response.json();
  return data.text;
}

function Field({ label, value, onChange, placeholder, multiline = false, type = "text", aiKind }) {
  const [loading, setLoading] = useState(false);
  const C = multiline ? "textarea" : "input";

  async function improve() {
    setLoading(true);
    try {
      onChange(await improveWithAI(aiKind, value));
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
          {loading ? "Yazılıyor…" : "✨ İyileştir"}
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
  return checks.reduce((total, [valid, points]) => total + (valid ? points : 0), 0);
}

function CVSection({ title, children, className = "" }) {
  return (
    <section className={`cv-section ${className}`}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function createCroppedPhoto(dataUrl, zoom, horizontal, vertical) {
  return new Promise((resolve, reject) => {
    if (!dataUrl) return resolve(null);

    const image = new Image();

    image.onload = () => {
      try {
        const size = 700;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;

        const ctx = canvas.getContext("2d");
        const width = image.naturalWidth;
        const height = image.naturalHeight;

        let cropWidth = width;
        let cropHeight = height;

        if (width > height) {
          cropWidth = height;
        } else {
          cropHeight = width;
        }

        cropWidth /= zoom;
        cropHeight /= zoom;

        const positionX = (50 + horizontal / 2) / 100;
        const positionY = (50 + vertical / 2) / 100;

        const sourceX = (width - cropWidth) * positionX;
        const sourceY = (height - cropHeight) * positionY;

        ctx.drawImage(
          image,
          sourceX,
          sourceY,
          cropWidth,
          cropHeight,
          0,
          0,
          size,
          size
        );

        resolve(canvas.toDataURL("image/jpeg", 0.92));
      } catch (error) {
        reject(error);
      }
    };

    image.onerror = () => reject(new Error("Fotoğraf PDF için hazırlanamadı."));
    image.src = dataUrl;
  });
}

function CVBuilder() {
  const [cv, setCv] = useState(initial);
  const [mode, setMode] = useState("student");
  const [tab, setTab] = useState("personal");
  const [busy, setBusy] = useState(false);
  const [fontSizes, setFontSizes] = useState(defaultFontSizes);
  const [skillsText, setSkillsText] = useState(initial.skills.join(", "));
  const [template, setTemplate] = useState("modern");

  // Koyu / açık tema tercihi
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("cvstudio-theme") || "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("cvstudio-theme", theme);
    } catch {
      // Tarayıcı depolaması kullanılamazsa uygulama çalışmaya devam eder.
    }
  }, [theme]);

  const [photo, setPhoto] = useState("");
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoHorizontal, setPhotoHorizontal] = useState(0);
  const [photoVertical, setPhotoVertical] = useState(0);

  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      content: "Merhaba! CV hazırlama konusunda sana yardımcı olabilirim. CV düzenleme, staj başvurusu, profil özeti veya yetenekler hakkında bana soru sorabilirsin."
    }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  const [feedbackCategory, setFeedbackCategory] = useState("Hata bildirimi");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackResult, setFeedbackResult] = useState("");

  const atsScore = useMemo(() => calculateATS(cv, mode), [cv, mode]);

  const getSize = key => {
    const value = Number(fontSizes[key]);
    if (!Number.isFinite(value) || value < 8 || value > 30) return defaultFontSizes[key];
    return value;
  };

  const changeFontSize = (key, value) => {
    if (value === "") {
      setFontSizes(old => ({ ...old, [key]: "" }));
      return;
    }
    const number = Number(value);
    if (!Number.isFinite(number)) return;
    setFontSizes(old => ({ ...old, [key]: Math.min(30, Math.max(8, number)) }));
  };

  const resetFontSizes = () => setFontSizes({ ...defaultFontSizes });

  const updatePersonal = (key, value) =>
    setCv(v => ({ ...v, personal: { ...v.personal, [key]: value } }));

  const updateStudent = (key, value) =>
    setCv(v => ({ ...v, student: { ...v.student, [key]: value } }));

  const updateList = (key, index, field, value) =>
    setCv(v => ({
      ...v,
      [key]: v[key].map((item, i) => i === index ? { ...item, [field]: value } : item)
    }));

  const addItem = (key, item) =>
    setCv(v => ({ ...v, [key]: [...v[key], item] }));

  const removeItem = (key, index) =>
    setCv(v => ({ ...v, [key]: v[key].filter((_, i) => i !== index) }));

  function changeSkills(value) {
    setSkillsText(value);
    setCv(old => ({
      ...old,
      skills: value.split(",").map(s => s.trim()).filter(Boolean)
    }));
  }

  function handlePhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      alert("Lütfen JPG veya PNG formatında bir fotoğraf seç.");
      e.target.value = "";
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      alert("Fotoğraf en fazla 3 MB olabilir.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || "");
      if (!result.startsWith("data:image/jpeg;base64,") &&
          !result.startsWith("data:image/png;base64,")) {
        alert("Fotoğraf okunamadı. Lütfen başka bir JPG veya PNG dosyası dene.");
        e.target.value = "";
        return;
      }

      setPhoto(result);
      setPhotoZoom(1);
      setPhotoHorizontal(0);
      setPhotoVertical(0);
    };

    reader.onerror = () => {
      alert("Fotoğraf okunurken bir hata oluştu.");
      e.target.value = "";
    };

    reader.readAsDataURL(file);
  }

  function resetPhotoAdjustments() {
    setPhotoZoom(1);
    setPhotoHorizontal(0);
    setPhotoVertical(0);
  }

  async function sendFeedback(e) {
    e.preventDefault();

    if (feedbackMessage.trim().length < 5) {
      setFeedbackResult("Mesaj en az 5 karakter olmalı.");
      return;
    }

    setFeedbackBusy(true);
    setFeedbackResult("");

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: feedbackCategory,
          message: feedbackMessage.trim(),
          contact: feedbackContact.trim() || null
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Geri bildirim gönderilemedi.");

      setFeedbackResult("Geri bildirimin başarıyla gönderildi. Teşekkür ederiz!");
      setFeedbackMessage("");
      setFeedbackContact("");
      setFeedbackCategory("Hata bildirimi");
    } catch (error) {
      setFeedbackResult(error.message);
    } finally {
      setFeedbackBusy(false);
    }
  }

  async function sendChat() {
    const message = chatInput.trim();
    if (!message || chatBusy) return;

    const updatedMessages = [...chatMessages, { role: "user", content: message }];
    setChatMessages(updatedMessages);
    setChatInput("");
    setChatBusy(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages.slice(-10).map(({ role, content }) => ({ role, content }))
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || data.message || "Yanıt alınamadı.");

      setChatMessages(old => [
        ...old,
        { role: "assistant", content: data.text || "Şu anda yanıt oluşturulamadı." }
      ]);
    } catch (error) {
      setChatMessages(old => [
        ...old,
        { role: "assistant", content: `Bir hata oluştu: ${error.message}` }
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

      const adjustedPhoto = photo
        ? await createCroppedPhoto(photo, photoZoom, photoHorizontal, photoVertical)
        : null;

      const response = await fetch("/api/cv/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...cv,
          mode,
          template,
          fontSizes: pdfFontSizes,
          photo: adjustedPhoto
        })
      });

      if (!response.ok) {
        let message = "PDF oluşturulamadı.";
        try {
          const data = await response.json();
          message = data.error || data.message || message;
        } catch {}
        throw new Error(message);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = mode === "student" ? "ogrenci-cv.pdf" : "ats-uyumlu-cv.pdf";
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
            <button className="remove" type="button" onClick={() => removeItem(key, i)}>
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

      <button className="add-button" type="button" onClick={() => addItem(key, { ...blank })}>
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

  const contactItems = [
    cv.personal.email,
    cv.personal.phone,
    cv.personal.city,
    cv.personal.linkedin,
    cv.personal.website
  ].filter(Boolean);

  const profileSection = (
    <>
      {mode === "student" && (
        <CVSection title="ÖĞRENCİ PROFİLİ">
          <p>
            {[
              cv.student.school,
              cv.student.grade,
              cv.student.department,
              cv.student.expectedGraduation && `Beklenen mezuniyet: ${cv.student.expectedGraduation}`
            ].filter(Boolean).join(" | ")}
          </p>
          {cv.student.objective && <p>{cv.student.objective}</p>}
        </CVSection>
      )}

      {cv.personal.summary && (
        <CVSection title={mode === "student" ? "KISA PROFİL" : "PROFİL"}>
          <p>{cv.personal.summary}</p>
        </CVSection>
      )}
    </>
  );

  const educationSection = cv.education.some(x => x.school || x.degree) && (
    <CVSection title="EĞİTİM">
      {cv.education.filter(x => x.school || x.degree).map((x, i) => (
        <div className="cv-item" key={i}>
          <b>{x.degree}{x.school ? ` — ${x.school}` : ""}</b>
          <div className="cv-meta">
            {[x.location, [x.start, x.end].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")}
          </div>
        </div>
      ))}
    </CVSection>
  );

  const experienceSection = cv.experience.some(x => x.role || x.company) && (
    <CVSection title={mode === "student" ? "STAJ VE DENEYİM" : "İŞ DENEYİMİ"}>
      {cv.experience.filter(x => x.role || x.company).map((x, i) => (
        <div className="cv-item" key={i}>
          <b>{x.role}{x.company ? ` — ${x.company}` : ""}</b>
          <div className="cv-meta">
            {[x.location, [x.start, x.end].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")}
          </div>
          <p>{x.description}</p>
        </div>
      ))}
    </CVSection>
  );

  const projectsSection = cv.projects.some(x => x.name || x.description) && (
    <CVSection title="PROJELER">
      {cv.projects.filter(x => x.name || x.description).map((x, i) => (
        <div className="cv-item" key={i}>
          <b>{x.name}</b>
          <div className="cv-meta">{[x.role, x.date].filter(Boolean).join(" | ")}</div>
          <p>{x.description}</p>
        </div>
      ))}
    </CVSection>
  );

  const activitiesSection = cv.activities.some(x => x.name || x.description) && (
    <CVSection title="KULÜP VE ETKİNLİKLER">
      {cv.activities.filter(x => x.name || x.description).map((x, i) => (
        <div className="cv-item" key={i}>
          <b>{x.name}</b>
          <div className="cv-meta">{[x.role, x.date].filter(Boolean).join(" | ")}</div>
          <p>{x.description}</p>
        </div>
      ))}
    </CVSection>
  );

  const certificatesSection = cv.certificates.some(x => x.name) && (
    <CVSection title="SERTİFİKALAR">
      {cv.certificates.filter(x => x.name).map((x, i) => (
        <div className="cv-item" key={i}>
          <b>{x.name}</b>
          <div className="cv-meta">{[x.issuer, x.date].filter(Boolean).join(" | ")}</div>
        </div>
      ))}
    </CVSection>
  );

  const skillsSection = cv.skills.length > 0 && (
    <CVSection title="YETENEKLER">
      <div className="cv-skills">
        {cv.skills.map((skill, i) => <span key={i}>{skill}</span>)}
      </div>
    </CVSection>
  );

  const languagesSection = cv.languages.some(x => x.name) && (
    <CVSection title="DİLLER">
      {cv.languages.filter(x => x.name).map((x, i) => (
        <div className="cv-language" key={i}>
          <b>{x.name}</b>
          {x.level && <span>{x.level}</span>}
        </div>
      ))}
    </CVSection>
  );

  const sidebarContent = (
    <>
      <CVSection title="İLETİŞİM">
        {contactItems.map((item, i) => <div className="cv-sidebar-contact" key={i}>{item}</div>)}
      </CVSection>
      {skillsSection}
      {languagesSection}
      {educationSection}
    </>
  );

  const mainContent = (
    <>
      {profileSection}
      {experienceSection}
      {projectsSection}
      {activitiesSection}
      {certificatesSection}
    </>
  );

  const photoPreviewStyle = {
    objectFit: "cover",
    objectPosition: `${50 + photoHorizontal / 2}% ${50 + photoVertical / 2}%`,
    transform: `scale(${photoZoom})`,
    transformOrigin: "center"
  };

  return (
    <div className="app-shell" data-theme={theme}>
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark">C</span> cv<span>studio</span>
        </a>
        <div className="top-actions">
          <span className="secure"><i /> Otomatik önizleme</span>

          <button
            type="button"
            className="mode-option theme-toggle"
            onClick={() => setTheme(current => current === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? "Açık moda geç" : "Koyu moda geç"}
            title={theme === "dark" ? "Açık moda geç" : "Koyu moda geç"}
          >
            {theme === "dark" ? "☀️ Açık mod" : "🌙 Koyu mod"}
          </button>

          <button className="primary" onClick={downloadPDF} disabled={busy}>
            {busy ? "Hazırlanıyor…" : "↓ PDF indir"}
          </button>
        </div>
      </header>

      <main className="workspace">
        <div className="intro">
          <div>
            <div className="eyebrow">KARİYERİNİ BİR ADIM ÖNE TAŞI</div>
            <h1>{mode === "student" ? "Öğrenci CV’ni oluştur." : "Profesyonel CV’ni oluştur."}</h1>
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
              <i style={{ width: `${(tabs.findIndex(t => t[0] === tab) + 1) / tabs.length * 100}%` }} />
            </div>
          </div>
        </div>

        <div className="mode-switch">
          <span>CV türü</span>
          <button className={mode === "student" ? "mode-option selected" : "mode-option"} onClick={() => changeMode("student")}>
            🎓 Öğrenci CV’si
          </button>
          <button className={mode === "general" ? "mode-option selected" : "mode-option"} onClick={() => changeMode("general")}>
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
              <span className="step">{tabs.findIndex(t => t[0] === tab) + 1} / {tabs.length}</span>
            </div>

            <nav className="tabs">
              {tabs.map(([id, name], i) => (
                <button key={id} className={tab === id ? "tab active" : "tab"} onClick={() => setTab(id)}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {name}
                </button>
              ))}
            </nav>

            <div className="form-content">
              {tab === "personal" && (
                <>
                  <SectionTitle hint={mode === "student"
                    ? "Eğitimini, hedefini ve iletişim bilgilerini öne çıkar."
                    : "İşe alım uzmanlarının sana ulaşmasını sağlayacak temel bilgiler."}>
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

                  <div className="entry" style={{ marginTop: 20 }}>
                    <div className="entry-head">
                      <b>Profil fotoğrafı</b>
                      {photo && (
                        <button type="button" className="remove" onClick={() => {
                          setPhoto("");
                          resetPhotoAdjustments();
                        }}>
                          Fotoğrafı kaldır
                        </button>
                      )}
                    </div>

                    <label className="field">
                      <span>Fotoğraf seç (JPG veya PNG, en fazla 3 MB)</span>
                      <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" onChange={handlePhoto} />
                    </label>

                    {photo && (
                      <div style={{
                        marginTop: 18,
                        padding: 16,
                        border: "1px solid #e2e8f0",
                        borderRadius: 12,
                        background: "#f8fafc"
                      }}>
                        <b style={{ display: "block", marginBottom: 12 }}>Fotoğrafını düzenle</b>

                        <div style={{
                          width: 190,
                          height: 190,
                          margin: "0 auto 18px",
                          overflow: "hidden",
                          borderRadius: 12,
                          background: "#e2e8f0",
                          border: "3px solid white",
                          boxShadow: "0 2px 12px rgba(15,23,42,.12)"
                        }}>
                          <img
                            src={photo}
                            alt="Düzenlenen profil fotoğrafı"
                            style={{
                              width: "100%",
                              height: "100%",
                              display: "block",
                              ...photoPreviewStyle
                            }}
                          />
                        </div>

                        <label className="field">
                          <span style={{ display: "flex", justifyContent: "space-between" }}>
                            <span>Yakınlaştırma</span>
                            <b>{photoZoom.toFixed(1)}x</b>
                          </span>
                          <input
                            type="range"
                            min="1"
                            max="3"
                            step="0.1"
                            value={photoZoom}
                            onChange={e => setPhotoZoom(Number(e.target.value))}
                          />
                        </label>

                        <label className="field" style={{ marginTop: 14 }}>
                          <span>Yatay konum</span>
                          <input
                            type="range"
                            min="-100"
                            max="100"
                            step="1"
                            value={photoHorizontal}
                            onChange={e => setPhotoHorizontal(Number(e.target.value))}
                          />
                        </label>

                        <label className="field" style={{ marginTop: 14 }}>
                          <span>Dikey konum</span>
                          <input
                            type="range"
                            min="-100"
                            max="100"
                            step="1"
                            value={photoVertical}
                            onChange={e => setPhotoVertical(Number(e.target.value))}
                          />
                        </label>

                        <button
                          type="button"
                          className="remove"
                          style={{ marginTop: 14 }}
                          onClick={resetPhotoAdjustments}
                        >
                          ↺ Düzenlemeyi sıfırla
                        </button>

                        <p style={{ color: "#64748b", fontSize: 11, marginBottom: 0 }}>
                          Kaydırma çubuklarıyla fotoğrafın çerçevede görünecek bölümünü ayarla.
                          PDF indirirken bu düzenleme uygulanır.
                        </p>
                      </div>
                    )}

                    <p style={{ color: "#64748b", fontSize: 11 }}>
                      Fotoğraf Modern, Kurumsal ve Yaratıcı şablonlarda görüntülenir.
                    </p>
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
                        <button className="remove" type="button" onClick={() => removeItem("languages", i)}>Kaldır</button>
                      </div>
                    ))}
                    <button className="add-button" type="button" onClick={() => addItem("languages", { name: "", level: "" })}>
                      ＋ Dil ekle
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="editor-footer">
              <span><i className="check">✓</i> Değişiklikler anında önizlenir</span>
              <button className="next" onClick={() => {
                const index = tabs.findIndex(x => x[0] === tab);
                setTab(tabs[(index + 1) % tabs.length][0]);
              }}>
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

            <div className="template-picker">
              <div className="entry-head">
                <div>
                  <b>CV şablonunu seç</b>
                  <p style={{ margin: "5px 0 0", color: "#64748b", fontSize: 12 }}>
                    Her şablon farklı bir sayfa düzeni kullanır.
                  </p>
                </div>
              </div>
              <div className="template-options">
                {templates.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className={template === item.id ? "template-option selected" : "template-option"}
                    onClick={() => setTemplate(item.id)}
                  >
                    <span className="template-symbol">{item.symbol}</span>
                    <b>{item.name}</b>
                    <span>{item.description}</span>
                  </button>
                ))}
              </div>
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
              <article className="paper" data-template={template} style={previewStyle}>
                {(template === "modern" || template === "corporate") ? (
                  <div className="cv-two-column">
                    <aside className="cv-sidebar">
                      <div className="cv-profile-photo">
                        {photo
                          ? <img src={photo} alt="Profil fotoğrafı" style={photoPreviewStyle} />
                          : <div className="cv-photo-placeholder">Fotoğraf</div>}
                      </div>
                      <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                      {cv.personal.headline && <div className="cv-headline">{cv.personal.headline}</div>}
                      {sidebarContent}
                    </aside>
                    <div className="cv-main">{mainContent}</div>
                  </div>
                ) : template === "creative" ? (
                  <div className="cv-creative-layout">
                    <header className="cv-creative-header">
                      {photo && <img src={photo} alt="Profil fotoğrafı" style={photoPreviewStyle} />}
                      <div>
                        <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                        <div className="cv-headline">{cv.personal.headline}</div>
                        <div className="cv-contact">{contactItems.join(" | ")}</div>
                      </div>
                    </header>
                    <div className="cv-creative-body">
                      {profileSection}
                      {educationSection}
                      {experienceSection}
                      {projectsSection}
                      {activitiesSection}
                      {certificatesSection}
                      {skillsSection}
                      {languagesSection}
                    </div>
                  </div>
                ) : (
                  <div className={`cv-single-column ${template}`}>
                    <header className="cv-single-header">
                      {photo && (
                        <img
                          src={photo}
                          alt="Profil fotoğrafı"
                          style={{
                            ...photoPreviewStyle,
                            width: 100,
                            height: 100,
                            borderRadius: "50%",
                            display: "block",
                            marginBottom: 12
                          }}
                        />
                      )}
                      <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                      <div className="cv-headline">{cv.personal.headline}</div>
                      <div className="cv-contact">{contactItems.join(" | ")}</div>
                    </header>
                    {profileSection}
                    {educationSection}
                    {experienceSection}
                    {projectsSection}
                    {activitiesSection}
                    {certificatesSection}
                    {skillsSection}
                    {languagesSection}
                  </div>
                )}
              </article>
            </div>

            <div className="preview-note">
              <span>ⓘ</span>
              <p>
                Fotoğraf düzenlemeleri canlı önizlemeye uygulanır. PDF indirirken de
                yakınlaştırma ve konum ayarların kullanılır.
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
            <span className="ai-status"><i /> Hazır</span>
          </div>

          <div className="ai-chat-messages">
            {chatMessages.map((message, index) => (
              <div key={index} className={`ai-message ${message.role === "user" ? "user-message" : "assistant-message"}`}>
                <span className="message-author">{message.role === "user" ? "Sen" : "CV Asistanı"}</span>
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

          <form className="ai-chat-form" onSubmit={e => {
            e.preventDefault();
            sendChat();
          }}>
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
          <div className="ai-chat-hint">Enter ile gönder, Shift + Enter ile yeni satır oluştur.</div>
        </section>

        <section className="panel" style={{ marginTop: 24, padding: 24, borderRadius: 16 }}>
          <span className="eyebrow">SENİN GÖRÜŞÜN ÖNEMLİ</span>
          <h2 style={{ marginTop: 8 }}>Geri bildirim gönder</h2>
          <p style={{ color: "#64748b" }}>Bir hata mı buldun, önerin mi var? Bize iletebilirsin.</p>

          <form onSubmit={sendFeedback}>
            <label className="field">
              <span>Geri bildirim türü</span>
              <select
                value={feedbackCategory}
                onChange={e => setFeedbackCategory(e.target.value)}
                style={{ width: "100%", padding: 12, border: "1px solid #cbd5e1", borderRadius: 9 }}
              >
                <option>Hata bildirimi</option>
                <option>Öneri</option>
                <option>Şikâyet</option>
                <option>Diğer</option>
              </select>
            </label>

            <label className="field" style={{ marginTop: 14 }}>
              <span>Mesajın</span>
              <textarea
                value={feedbackMessage}
                onChange={e => setFeedbackMessage(e.target.value)}
                placeholder="Görüşünü veya karşılaştığın sorunu yaz..."
                rows={5}
                maxLength={3000}
                required
                style={{ width: "100%", boxSizing: "border-box", padding: 12, border: "1px solid #cbd5e1", borderRadius: 9 }}
              />
              <small>{feedbackMessage.length}/3000</small>
            </label>

            <label className="field" style={{ marginTop: 14 }}>
              <span>İletişim bilgisi (isteğe bağlı)</span>
              <input
                value={feedbackContact}
                onChange={e => setFeedbackContact(e.target.value)}
                placeholder="E-posta veya iletişim bilgisi"
                maxLength={200}
                style={{ width: "100%", boxSizing: "border-box", padding: 12, border: "1px solid #cbd5e1", borderRadius: 9 }}
              />
            </label>

            {feedbackResult && (
              <p role="status" style={{
                color: feedbackResult.includes("başarıyla") ? "#15803d" : "#dc2626",
                marginTop: 12
              }}>
                {feedbackResult}
              </p>
            )}

            <button className="primary" type="submit" disabled={feedbackBusy || feedbackMessage.trim().length < 5} style={{ marginTop: 14 }}>
              {feedbackBusy ? "Gönderiliyor…" : "Geri bildirimi gönder"}
            </button>
          </form>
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

/* ERİŞİM KODU VE YÖNETİM PANELİ */

function AppRouter() {
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const [password, setPassword] = useState("");
  const [adminError, setAdminError] = useState("");
  const [codes, setCodes] = useState([]);
  const [newCodes, setNewCodes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [adminVerified, setAdminVerified] = useState(false);

  const [feedbackItems, setFeedbackItems] = useState([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  const adminPage = window.location.pathname === "/admin";

  useEffect(() => {
    if (adminPage) {
      setChecking(false);
      return;
    }

    fetch("/api/access/status")
      .then(response => {
        if (!response.ok) throw new Error("Sunucu yanıt vermedi.");
        return response.json();
      })
      .then(data => setAuthorized(Boolean(data.authorized)))
      .catch(() => setError("Sunucuya bağlanılamadı. Sayfayı yenile."))
      .finally(() => setChecking(false));
  }, [adminPage]);

  async function login(e) {
    e.preventDefault();
    setError("");

    try {
      const response = await fetch("/api/access/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || data.message || "Kod geçersiz veya başka bir tarayıcıya bağlı.");
      }
      setAuthorized(true);
    } catch (err) {
      setError(err.message);
    }
  }

  async function adminRequest(path, method = "GET", body) {
    const response = await fetch(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": password
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || data.message || "İşlem başarısız.");
    return data;
  }

  async function loadFeedback() {
    setFeedbackLoading(true);
    try {
      const data = await adminRequest("/api/admin/feedback");
      setFeedbackItems(data.feedback || []);
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setFeedbackLoading(false);
    }
  }

  async function updateFeedbackStatus(id, status) {
    setFeedbackLoading(true);
    setAdminError("");
    try {
      await adminRequest(`/api/admin/feedback/${id}`, "PATCH", { status });
      await loadFeedback();
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setFeedbackLoading(false);
    }
  }

  async function loadCodes() {
    setLoading(true);
    setAdminError("");
    try {
      const data = await adminRequest("/api/admin/codes");
      setCodes(data.codes || []);
      setAdminVerified(true);
      await loadFeedback();
    } catch (err) {
      setAdminError(err.message);
      setAdminVerified(false);
    } finally {
      setLoading(false);
    }
  }

  async function generateCodes() {
    setLoading(true);
    setAdminError("");
    try {
      const data = await adminRequest("/api/admin/codes/generate", "POST", { count: 50 });
      setNewCodes(data.codes || []);
      const refreshed = await adminRequest("/api/admin/codes");
      setCodes(refreshed.codes || []);
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function manageCode(id, action) {
    const message = action === "revoke"
      ? "Bu kod iptal edilsin mi?"
      : "Bu kodun cihaz bağlantısı sıfırlansın mı?";

    if (!window.confirm(message)) return;

    setLoading(true);
    setAdminError("");
    try {
      await adminRequest(`/api/admin/codes/${id}/${action}`, "POST");
      const refreshed = await adminRequest("/api/admin/codes");
      setCodes(refreshed.codes || []);
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const pageStyle = {
    minHeight: "100vh",
    background: "#f1f5f9",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    fontFamily: "Arial, sans-serif"
  };

  const cardStyle = {
    width: "100%",
    maxWidth: 480,
    background: "#fff",
    padding: 30,
    borderRadius: 18,
    boxShadow: "0 10px 35px rgba(0,0,0,.08)"
  };

  const inputStyle = {
    width: "100%",
    boxSizing: "border-box",
    padding: 13,
    border: "1px solid #cbd5e1",
    borderRadius: 9,
    fontSize: 15,
    margin: "12px 0"
  };

  const buttonStyle = {
    width: "100%",
    padding: 13,
    border: 0,
    borderRadius: 9,
    background: "#4f46e5",
    color: "#fff",
    fontWeight: 700,
    fontSize: 15,
    cursor: "pointer",
    marginTop: 8
  };

  if (checking) return <div style={pageStyle}>Erişim kontrol ediliyor…</div>;

  if (adminPage) {
    return (
      <div style={{ ...pageStyle, alignItems: "flex-start" }}>
        <div style={{ ...cardStyle, maxWidth: 850 }}>
          <h1>CV Studio Yönetim Paneli</h1>
          <p>Yönetici şifreni girerek erişim kodlarını yönetebilirsin.</p>

          <input
            type="password"
            placeholder="Yönetici şifresi"
            value={password}
            onChange={e => setPassword(e.target.value)}
            style={inputStyle}
          />

          <button style={buttonStyle} onClick={loadCodes} disabled={!password || loading}>
            {loading ? "Kontrol ediliyor…" : "Yönetici girişini doğrula"}
          </button>

          {adminError && <p style={{ color: "#dc2626" }}>{adminError}</p>}

          {adminVerified && (
            <>
              <hr style={{ margin: "25px 0" }} />
              <h2>Erişim kodları</h2>

              <button style={buttonStyle} onClick={generateCodes} disabled={loading}>
                {loading ? "İşleniyor…" : "50 yeni kod oluştur"}
              </button>

              {newCodes.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h3>Yeni oluşturulan kodlar</h3>
                  <p>Kodları şimdi kopyalayıp güvenli bir yerde sakla. Açık kodlar daha sonra tekrar gösterilemez.</p>
                  <textarea
                    readOnly
                    value={newCodes.join("\n")}
                    style={{ ...inputStyle, minHeight: 200, fontFamily: "monospace" }}
                  />
                  <button style={buttonStyle} onClick={() => navigator.clipboard.writeText(newCodes.join("\n"))}>
                    Kodları kopyala
                  </button>
                </div>
              )}

              <h2 style={{ marginTop: 30 }}>Mevcut kodlar</h2>
              <button style={{ ...buttonStyle, background: "#334155" }} onClick={loadCodes} disabled={loading}>
                Listeyi yenile
              </button>

              {codes.map(item => (
                <div key={item.id} style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: 14,
                  marginTop: 12,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap"
                }}>
                  <div>
                    <b>{item.is_bound ? "Kullanılmış" : "Kullanılmamış"}</b>
                    <div>{item.is_active ? "Aktif" : "İptal edilmiş"}</div>
                    <small>{item.activated_at || item.created_at || ""}</small>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button disabled={loading || !item.is_active} onClick={() => manageCode(item.id, "reset")}>
                      Cihazı sıfırla
                    </button>
                    <button disabled={loading || !item.is_active} onClick={() => manageCode(item.id, "revoke")}>
                      İptal et
                    </button>
                  </div>
                </div>
              ))}

              <hr style={{ margin: "30px 0" }} />

              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10
              }}>
                <div>
                  <h2>Geri bildirimler</h2>
                  <p style={{ color: "#64748b" }}>Kullanıcılardan gelen hata bildirimleri ve öneriler.</p>
                </div>
                <button
                  style={{ ...buttonStyle, width: "auto", padding: "10px 16px" }}
                  onClick={loadFeedback}
                  disabled={feedbackLoading}
                >
                  {feedbackLoading ? "Yükleniyor…" : "Geri bildirimleri yenile"}
                </button>
              </div>

              <p>Toplam geri bildirim: <b>{feedbackItems.length}</b></p>

              {feedbackItems.length === 0 && !feedbackLoading && (
                <p style={{ padding: 18, background: "#f8fafc", borderRadius: 10, color: "#64748b" }}>
                  Henüz geri bildirim gönderilmemiş.
                </p>
              )}

              {feedbackItems.map(item => (
                <div key={item.id} style={{
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  padding: 16,
                  marginTop: 12,
                  background: "#fff"
                }}>
                  <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10
                  }}>
                    <b>{item.category}</b>
                    <span style={{
                      fontSize: 12,
                      padding: "5px 9px",
                      borderRadius: 20,
                      background: item.status === "Çözüldü" ? "#dcfce7" : item.status === "Okundu" ? "#dbeafe" : "#fef3c7",
                      color: item.status === "Çözüldü" ? "#166534" : item.status === "Okundu" ? "#1d4ed8" : "#92400e"
                    }}>
                      {item.status}
                    </span>
                  </div>

                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "12px 0" }}>
                    {item.message}
                  </p>

                  {item.contact && <p style={{ color: "#475569", fontSize: 13 }}>İletişim: {item.contact}</p>}

                  <small style={{ color: "#64748b" }}>
                    {item.created_at ? new Date(item.created_at).toLocaleString("tr-TR") : ""}
                  </small>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                    {["Yeni", "Okundu", "Çözüldü"].map(status => (
                      <button
                        key={status}
                        disabled={feedbackLoading || item.status === status}
                        onClick={() => updateFeedbackStatus(item.id, status)}
                        style={{
                          padding: "8px 12px",
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          background: item.status === status ? "#e2e8f0" : "#fff",
                          cursor: "pointer"
                        }}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}

          <p style={{ marginTop: 25 }}>
            <a href="/">CV Studio ana sayfasına dön</a>
          </p>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div style={pageStyle}>
        <form onSubmit={login} style={cardStyle}>
          <div style={{ fontSize: 42, fontWeight: 800, color: "#4f46e5" }}>C</div>
          <h1>CV Studio</h1>
          <p>Devam etmek için sana verilen erişim kodunu gir.</p>

          <input
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase())}
            placeholder="12 karakterli erişim kodu"
            maxLength={12}
            style={inputStyle}
            required
          />

          {error && <p style={{ color: "#dc2626" }}>{error}</p>}

          <button type="submit" style={buttonStyle} disabled={code.trim().length !== 12}>
            Giriş yap
          </button>
        </form>
      </div>
    );
  }

  return <CVBuilder />;
}

createRoot(document.getElementById("root")).render(<AppRouter />);
