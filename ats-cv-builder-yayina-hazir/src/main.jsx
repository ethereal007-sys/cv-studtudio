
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
  education: [{ degree: "Bölüm / Alan", school: "Okul adı", location: "Şehir", start: "2022", end: "2026" }],
  projects: [{ name: "Proje adı", role: "Görevin / kullandığın teknolojiler", date: "2026", description: "Projenin amacını, katkını ve sonucunu anlat." }],
  activities: [],
  certificates: [],
  skills: ["İletişim", "Takım çalışması", "Problem çözme"],
  languages: [{ name: "İngilizce", level: "Orta" }]
};

const defaultFontSizes = {
  name: 26, headline: 15, section: 13, item: 12, body: 10, contact: 9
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
  if (!response.ok) throw new Error("Şu anda yanıt alınamadı.");
  return (await response.json()).text;
}

function Field({ label, value, onChange, placeholder, multiline = false, type = "text", aiKind }) {
  const [loading, setLoading] = useState(false);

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
      {multiline ? (
        <textarea value={value ?? ""} placeholder={placeholder || ""} onChange={e => onChange(e.target.value)} rows={4} />
      ) : (
        <input type={type} value={value ?? ""} placeholder={placeholder || ""} onChange={e => onChange(e.target.value)} />
      )}
      {aiKind && (
        <button type="button" className="ai-btn" onClick={improve} disabled={loading || !value}>
          {loading ? "Yazılıyor…" : "✨ Metni iyileştir"}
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

function CVSection({ title, children }) {
  return <section className="cv-section"><h3>{title}</h3>{children}</section>;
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
        let cropWidth = Math.min(width, height);
        let cropHeight = cropWidth;
        cropWidth /= zoom;
        cropHeight /= zoom;
        const x = (width - cropWidth) * ((50 + horizontal / 2) / 100);
        const y = (height - cropHeight) * ((50 + vertical / 2) / 100);
        ctx.drawImage(image, x, y, cropWidth, cropHeight, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.92));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error("Fotoğraf hazırlanamadı."));
    image.src = dataUrl;
  });
}

function CVBuilder() {
  const [cv, setCv] = useState(initial);
  const [mode, setMode] = useState("student");
  const [tab, setTab] = useState("personal");
  const [view, setView] = useState("home");
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("cvstudio-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  const [busy, setBusy] = useState(false);
  const [fontSizes, setFontSizes] = useState(defaultFontSizes);
  const [skillsText, setSkillsText] = useState(initial.skills.join(", "));
  const [template, setTemplate] = useState("modern");
  const [photo, setPhoto] = useState("");
  const [photoZoom, setPhotoZoom] = useState(1);
  const [photoHorizontal, setPhotoHorizontal] = useState(0);
  const [photoVertical, setPhotoVertical] = useState(0);

  const [chatMessages, setChatMessages] = useState([{
    role: "assistant",
    content: "Merhaba! CV hazırlama, staj başvurusu ve kariyer hedeflerin konusunda sana yardımcı olabilirim."
  }]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  const [feedbackCategory, setFeedbackCategory] = useState("Hata bildirimi");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackResult, setFeedbackResult] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("cvstudio-theme", theme);
    } catch {}
  }, [theme]);

  const atsScore = useMemo(() => calculateATS(cv, mode), [cv, mode]);

  const tabs = mode === "student"
    ? [
        ["personal", "Öğrenci profili", "01"],
        ["education", "Eğitim", "02"],
        ["projects", "Projeler", "03"],
        ["activities", "Aktiviteler", "04"],
        ["skills", "Yetenekler", "05"],
        ["experience", "Staj / Deneyim", "06"]
      ]
    : [
        ["personal", "Kişisel bilgiler", "01"],
        ["experience", "Deneyim", "02"],
        ["education", "Eğitim", "03"],
        ["skills", "Yetenekler", "04"]
      ];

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
    setCv(v => ({ ...v, [key]: [...v[key], { ...item }] }));

  const removeItem = (key, index) =>
    setCv(v => ({ ...v, [key]: v[key].filter((_, i) => i !== index) }));

  function changeSkills(value) {
    setSkillsText(value);
    setCv(old => ({
      ...old,
      skills: value.split(",").map(s => s.trim()).filter(Boolean)
    }));
  }

  function changeMode(next) {
    setMode(next);
    setTab("personal");
  }

  function openBuilder() {
    setView("builder");
    setTab("personal");
  }

  function handlePhoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      alert("JPG veya PNG formatında fotoğraf seç.");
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
      if (!result.startsWith("data:image/")) {
        alert("Fotoğraf okunamadı.");
        return;
      }
      setPhoto(result);
      setPhotoZoom(1);
      setPhotoHorizontal(0);
      setPhotoVertical(0);
    };
    reader.readAsDataURL(file);
  }

  async function downloadPDF() {
    setBusy(true);
    try {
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
          fontSizes: Object.fromEntries(
            Object.entries(fontSizes).map(([key, value]) => [
              key,
              Math.min(30, Math.max(8, Number(value) || defaultFontSizes[key]))
            ])
          ),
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
      a.download = mode === "student" ? "ogrenci-cv.pdf" : "profesyonel-cv.pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendChat() {
    const message = chatInput.trim();
    if (!message || chatBusy) return;
    const updated = [...chatMessages, { role: "user", content: message }];
    setChatMessages(updated);
    setChatInput("");
    setChatBusy(true);
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updated.slice(-10).map(({ role, content }) => ({ role, content }))
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || data.message || "Yanıt alınamadı.");
      setChatMessages(old => [...old, {
        role: "assistant",
        content: data.text || "Yanıt oluşturulamadı."
      }]);
    } catch (error) {
      setChatMessages(old => [...old, {
        role: "assistant",
        content: `Bir hata oluştu: ${error.message}`
      }]);
    } finally {
      setChatBusy(false);
    }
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

  const contactItems = [
    cv.personal.email, cv.personal.phone, cv.personal.city,
    cv.personal.linkedin, cv.personal.website
  ].filter(Boolean);

  const getSize = key => {
    const n = Number(fontSizes[key]);
    return Number.isFinite(n) && n >= 8 && n <= 30 ? n : defaultFontSizes[key];
  };

  const previewStyle = {
    "--cv-name-size": `${getSize("name")}pt`,
    "--cv-headline-size": `${getSize("headline")}pt`,
    "--cv-section-size": `${getSize("section")}pt`,
    "--cv-item-size": `${getSize("item")}pt`,
    "--cv-body-size": `${getSize("body")}pt`,
    "--cv-contact-size": `${getSize("contact")}pt`
  };

  const photoStyle = {
    objectFit: "cover",
    objectPosition: `${50 + photoHorizontal / 2}% ${50 + photoVertical / 2}%`,
    transform: `scale(${photoZoom})`,
    transformOrigin: "center"
  };

  const profileSection = (
    <>
      {mode === "student" && (
        <CVSection title="ÖĞRENCİ PROFİLİ">
          <p>{[
            cv.student.school,
            cv.student.grade,
            cv.student.department,
            cv.student.expectedGraduation && `Beklenen mezuniyet: ${cv.student.expectedGraduation}`
          ].filter(Boolean).join(" | ")}</p>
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
          <div className="cv-meta">{[x.location, [x.start, x.end].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")}</div>
        </div>
      ))}
    </CVSection>
  );

  const experienceSection = cv.experience.some(x => x.role || x.company) && (
    <CVSection title={mode === "student" ? "STAJ VE DENEYİM" : "İŞ DENEYİMİ"}>
      {cv.experience.filter(x => x.role || x.company).map((x, i) => (
        <div className="cv-item" key={i}>
          <b>{x.role}{x.company ? ` — ${x.company}` : ""}</b>
          <div className="cv-meta">{[x.location, [x.start, x.end].filter(Boolean).join(" – ")].filter(Boolean).join(" | ")}</div>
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
      <div className="cv-skills">{cv.skills.map((x, i) => <span key={i}>{x}</span>)}</div>
    </CVSection>
  );

  const languagesSection = cv.languages.some(x => x.name) && (
    <CVSection title="DİLLER">
      {cv.languages.filter(x => x.name).map((x, i) => (
        <div className="cv-language" key={i}><b>{x.name}</b><span>{x.level}</span></div>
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

  const itemEditor = (key, items, fields, blank, title, addLabel) => (
    <>
      {items.map((item, i) => (
        <div className="entry" key={i}>
          <div className="entry-head">
            <b>{title} {i + 1}</b>
            <button className="remove" type="button" onClick={() => removeItem(key, i)}>Kaldır</button>
          </div>
          <div className="form-grid">
            {fields.map(f => (
              <div className={f.full ? "full" : ""} key={f.key}>
                <Field
                  label={f.label}
                  value={item[f.key]}
                  multiline={!!f.multiline}
                  onChange={v => updateList(key, i, f.key, v)}
                  aiKind={f.aiKind}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
      <button className="add-button" type="button" onClick={() => addItem(key, blank)}>＋ {addLabel}</button>
    </>
  );

  const navItems = [
    { id: "home", icon: "⌂", label: "Genel Bakış" },
    { id: "builder", icon: "▤", label: "CV Oluştur" },
    { id: "templates", icon: "▦", label: "Şablonlar" },
    { id: "assistant", icon: "✧", label: "CV Asistanı" },
    { id: "feedback", icon: "✉", label: "Geri Bildirim" }
  ];

  function navigate(id) {
    if (id === "templates") {
      setView("builder");
      setTab("personal");
      return;
    }
    setView(id);
  }

  function renderEditor() {
    return (
      <div className="columns">
        <section className="editor panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">CV DÜZENLEYİCİ</span>
              <h2>Bilgilerini düzenle</h2>
            </div>
            <span className="step">{tabs.findIndex(t => t[0] === tab) + 1} / {tabs.length}</span>
          </div>

          <nav className="tabs">
            {tabs.map(([id, name, number]) => (
              <button key={id} className={tab === id ? "tab active" : "tab"} onClick={() => setTab(id)}>
                <span>{number}</span>{name}
              </button>
            ))}
          </nav>

          <div className="form-content">
            {tab === "personal" && (
              <>
                <SectionTitle hint="CV üzerinde görünmesini istediğin temel bilgileri doldur.">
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
                      <Field label="Sınıf" value={cv.student.grade} onChange={v => updateStudent("grade", v)} />
                      <Field label="Alan / Bölüm" value={cv.student.department} onChange={v => updateStudent("department", v)} />
                      <Field label="Beklenen mezuniyet" value={cv.student.expectedGraduation} onChange={v => updateStudent("expectedGraduation", v)} />
                      <div className="full">
                        <Field label="Kariyer hedefi / Öğrenci özeti" multiline aiKind="summary" value={cv.student.objective} onChange={v => updateStudent("objective", v)} />
                      </div>
                    </>
                  )}
                  <div className="full">
                    <Field label="Profil özeti" multiline aiKind="summary" value={cv.personal.summary} onChange={v => updatePersonal("summary", v)} />
                  </div>
                </div>

                <div className="entry">
                  <div className="entry-head">
                    <b>Profil fotoğrafı</b>
                    {photo && <button className="remove" onClick={() => setPhoto("")}>Fotoğrafı kaldır</button>}
                  </div>
                  <Field label="Fotoğraf seçimi" />
                  <input type="file" accept="image/jpeg,image/png" onChange={handlePhoto} />
                  <p className="muted">JPG veya PNG, en fazla 3 MB.</p>
                  {photo && (
                    <div className="photo-editor">
                      <img src={photo} alt="Profil fotoğrafı" style={photoStyle} />
                      <label className="field">
                        <span>Yakınlaştırma: {photoZoom.toFixed(1)}x</span>
                        <input type="range" min="1" max="3" step=".1" value={photoZoom} onChange={e => setPhotoZoom(Number(e.target.value))} />
                      </label>
                      <label className="field">
                        <span>Yatay konum</span>
                        <input type="range" min="-100" max="100" value={photoHorizontal} onChange={e => setPhotoHorizontal(Number(e.target.value))} />
                      </label>
                      <label className="field">
                        <span>Dikey konum</span>
                        <input type="range" min="-100" max="100" value={photoVertical} onChange={e => setPhotoVertical(Number(e.target.value))} />
                      </label>
                      <button className="remove" onClick={() => {
                        setPhotoZoom(1);
                        setPhotoHorizontal(0);
                        setPhotoVertical(0);
                      }}>Düzenlemeyi sıfırla</button>
                    </div>
                  )}
                </div>
              </>
            )}

            {tab === "experience" && (
              <>
                <SectionTitle hint="Staj, iş ve gönüllü deneyimlerini ekleyebilirsin.">Deneyimler</SectionTitle>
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
                <SectionTitle hint="Okul, bölüm ve eğitim tarihlerini ekle.">Eğitim bilgileri</SectionTitle>
                {itemEditor("education", cv.education, [
                  { key: "degree", label: "Bölüm / Derece" },
                  { key: "school", label: "Okul" },
                  { key: "location", label: "Konum" },
                  { key: "start", label: "Başlangıç" },
                  { key: "end", label: "Bitiş / Mezuniyet" }
                ], blankEdu, "Eğitim", "Eğitim ekle")}
              </>
            )}

            {tab === "projects" && (
              <>
                <SectionTitle hint="Okul, yazılım, tasarım ve kişisel projelerini ekle.">Projeler</SectionTitle>
                {itemEditor("projects", cv.projects, [
                  { key: "name", label: "Proje adı" },
                  { key: "role", label: "Rolün / Kullanılan araçlar" },
                  { key: "date", label: "Tarih" },
                  { key: "description", label: "Proje açıklaması", full: true, multiline: true, aiKind: "bullet" }
                ], blankProject, "Proje", "Proje ekle")}
              </>
            )}

            {tab === "activities" && (
              <>
                <SectionTitle hint="Kulüp, yarışma, gönüllülük ve okul etkinlikleri.">Aktiviteler</SectionTitle>
                {itemEditor("activities", cv.activities, [
                  { key: "name", label: "Kulüp / Etkinlik" },
                  { key: "role", label: "Görev" },
                  { key: "date", label: "Tarih" },
                  { key: "description", label: "Açıklama", full: true, multiline: true, aiKind: "bullet" }
                ], blankActivity, "Etkinlik", "Aktivite ekle")}
                <div className="entry">
                  <b>Sertifikalar</b>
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
                <SectionTitle hint="Yeteneklerini virgülle ayırarak yaz.">Yetenekler ve diller</SectionTitle>
                <Field label="Yetenekler" multiline value={skillsText} onChange={changeSkills} placeholder="Excel, Python, iletişim..." />
                <div className="entry">
                  <div className="entry-head"><b>Yabancı diller</b></div>
                  {cv.languages.map((x, i) => (
                    <div className="form-grid language-row" key={i}>
                      <Field label="Dil" value={x.name} onChange={v => updateList("languages", i, "name", v)} />
                      <Field label="Seviye" value={x.level} onChange={v => updateList("languages", i, "level", v)} />
                      <button className="remove" onClick={() => removeItem("languages", i)}>Kaldır</button>
                    </div>
                  ))}
                  <button className="add-button" onClick={() => addItem("languages", { name: "", level: "" })}>＋ Dil ekle</button>
                </div>
              </>
            )}
          </div>

          <div className="editor-footer">
            <span><i className="check">✓</i> Değişiklikler otomatik önizlenir</span>
            <button className="next" onClick={() => {
              const index = tabs.findIndex(x => x[0] === tab);
              setTab(tabs[(index + 1) % tabs.length][0]);
            }}>Sonraki bölüm →</button>
          </div>
        </section>

        <section className="preview-area">
          <div className="preview-head">
            <div><span className="eyebrow">CANLI ÖNİZLEME</span><h2>CV görünümü</h2></div>
            <span className="ats-pill">ATS: {atsScore}/100</span>
          </div>

          <div className="template-picker">
            <div className="entry-head"><b>Şablonunu seç</b></div>
            <div className="template-options">
              {templates.map(item => (
                <button key={item.id} className={template === item.id ? "template-option selected" : "template-option"} onClick={() => setTemplate(item.id)}>
                  <span className="template-symbol">{item.symbol}</span>
                  <b>{item.name}</b>
                  <span>{item.description}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="entry">
            <div className="entry-head">
              <b>Yazı boyutları</b>
              <button className="remove" onClick={() => setFontSizes(defaultFontSizes)}>Varsayılana dön</button>
            </div>
            <div className="form-grid">
              {Object.entries({
                name: "Ad soyad",
                headline: "Pozisyon başlığı",
                section: "Bölüm başlıkları",
                item: "Okul / Şirket isimleri",
                body: "Açıklamalar",
                contact: "İletişim bilgileri"
              }).map(([key, label]) => (
                <Field key={key} label={`${label} (pt)`} type="number" value={fontSizes[key]} onChange={v => setFontSizes(old => ({ ...old, [key]: v }))} />
              ))}
            </div>
          </div>

          <div className="paper-wrap">
            <article className="paper" data-template={template} style={previewStyle}>
              {(template === "modern" || template === "corporate") ? (
                <div className="cv-two-column">
                  <aside className="cv-sidebar">
                    <div className="cv-profile-photo">
                      {photo ? <img src={photo} alt="Profil" style={photoStyle} /> : <div className="cv-photo-placeholder">Fotoğraf</div>}
                    </div>
                    <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                    <div className="cv-headline">{cv.personal.headline}</div>
                    {sidebarContent}
                  </aside>
                  <div className="cv-main">{mainContent}</div>
                </div>
              ) : template === "creative" ? (
                <div className="cv-creative-layout">
                  <header className="cv-creative-header">
                    {photo && <img src={photo} alt="Profil" style={photoStyle} />}
                    <div>
                      <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                      <div className="cv-headline">{cv.personal.headline}</div>
                      <div className="cv-contact">{contactItems.join(" | ")}</div>
                    </div>
                  </header>
                  <div className="cv-creative-body">
                    {profileSection}{educationSection}{experienceSection}{projectsSection}
                    {activitiesSection}{certificatesSection}{skillsSection}{languagesSection}
                  </div>
                </div>
              ) : (
                <div className={`cv-single-column ${template}`}>
                  <header className="cv-single-header">
                    {photo && <img src={photo} alt="Profil" style={{ ...photoStyle, width: 100, height: 100, borderRadius: "50%" }} />}
                    <h1>{cv.personal.fullName || "Ad Soyad"}</h1>
                    <div className="cv-headline">{cv.personal.headline}</div>
                    <div className="cv-contact">{contactItems.join(" | ")}</div>
                  </header>
                  {profileSection}{educationSection}{experienceSection}{projectsSection}
                  {activitiesSection}{certificatesSection}{skillsSection}{languagesSection}
                </div>
              )}
            </article>
          </div>
          <p className="preview-note">ⓘ Fotoğraf ve yazı düzenlemeleri PDF çıktısına da uygulanır.</p>
        </section>
      </div>
    );
  }

  function renderAssistant() {
    return (
      <section className="panel ai-chat-page">
        <div className="ai-chat-header">
          <div><span className="eyebrow">CV STUDIO AI</span><h2>CV Asistanın</h2><p>CV ve kariyer sorularını burada konuşabilirsin.</p></div>
          <span className="ai-status">● Hazır</span>
        </div>
        <div className="ai-chat-messages">
          {chatMessages.map((message, index) => (
            <div key={index} className={`ai-message ${message.role === "user" ? "user-message" : "assistant-message"}`}>
              <span className="message-author">{message.role === "user" ? "Sen" : "CV Asistanı"}</span>
              <p>{message.content}</p>
            </div>
          ))}
          {chatBusy && <div className="ai-message assistant-message"><p>Yanıt hazırlanıyor…</p></div>}
        </div>
        <form className="ai-chat-form" onSubmit={e => { e.preventDefault(); sendChat(); }}>
          <textarea value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendChat();
            }
          }} placeholder="CV hakkında bir soru yaz..." rows={3} disabled={chatBusy} />
          <button className="primary" type="submit" disabled={chatBusy || !chatInput.trim()}>Gönder ↑</button>
        </form>
        <p className="muted">Enter ile gönder, Shift + Enter ile yeni satır oluştur.</p>
      </section>
    );
  }

  function renderFeedback() {
    return (
      <section className="panel feedback-page">
        <span className="eyebrow">GÖRÜŞLERİN BİZİ GELİŞTİRİR</span>
        <h2>Geri bildirim gönder</h2>
        <p className="muted">Bir hata mı buldun veya bir önerin mi var? Bize yazabilirsin.</p>
        <form onSubmit={sendFeedback}>
          <label className="field">
            <span>Geri bildirim türü</span>
            <select value={feedbackCategory} onChange={e => setFeedbackCategory(e.target.value)}>
              <option>Hata bildirimi</option><option>Öneri</option><option>Şikâyet</option><option>Diğer</option>
            </select>
          </label>
          <Field label="Mesajın" multiline value={feedbackMessage} onChange={setFeedbackMessage} placeholder="Görüşünü veya karşılaştığın sorunu yaz..." />
          <small>{feedbackMessage.length}/3000</small>
          <Field label="İletişim bilgisi (isteğe bağlı)" value={feedbackContact} onChange={setFeedbackContact} placeholder="E-posta veya iletişim bilgisi" />
          {feedbackResult && <p role="status" className="feedback-result">{feedbackResult}</p>}
          <button className="primary" type="submit" disabled={feedbackBusy || feedbackMessage.trim().length < 5}>
            {feedbackBusy ? "Gönderiliyor…" : "Geri bildirimi gönder"}
          </button>
        </form>
      </section>
    );
  }

  function renderHome() {
    return (
      <div className="dashboard">
        <section className="dashboard-hero">
          <div className="hero-copy">
            <span className="eyebrow">CV STUDIO'YA HOŞ GELDİN</span>
            <h1>Geleceğini anlatan CV'ni <span>oluştur.</span></h1>
            <p>Bilgilerini düzenle, sana uygun tasarımı seç ve profesyonel CV'ni birkaç adımda hazırla.</p>
            <div className="hero-actions">
              <button className="primary hero-cta" onClick={openBuilder}>＋ CV oluşturmaya başla</button>
              <button className="secondary" onClick={() => setView("templates")}>Şablonları incele</button>
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-glow" />
            <div className="hero-document">
              <div className="hero-doc-top"><span /><span /><span /></div>
              <div className="hero-doc-profile"><i /><div><b /><small /></div></div>
              <div className="hero-doc-line long" /><div className="hero-doc-line" />
              <div className="hero-doc-section" />
              <div className="hero-doc-line long" /><div className="hero-doc-line short" />
              <div className="hero-doc-section" />
              <div className="hero-doc-line long" /><div className="hero-doc-line" />
            </div>
            <div className="hero-floating-card">✦ Profesyonel görünüm</div>
          </div>
        </section>

        <div className="dashboard-heading">
          <div><span className="eyebrow">ÇALIŞMA ALANIN</span><h2>Her şey hazır.</h2></div>
          <span className="dashboard-date">CV Studio</span>
        </div>

        <div className="dashboard-stats">
          <div className="stat-card"><span className="stat-icon purple">▤</span><div><b>5</b><span>Farklı CV şablonu</span></div></div>
          <div className="stat-card"><span className="stat-icon blue">✧</span><div><b>AI</b><span>Yazı iyileştirme asistanı</span></div></div>
          <div className="stat-card"><span className="stat-icon pink">✓</span><div><b>ATS</b><span>CV puanlama desteği</span></div></div>
        </div>

        <div className="dashboard-cards">
          <button className="feature-card feature-primary" onClick={openBuilder}>
            <span className="feature-icon">＋</span><span className="eyebrow">İLK ADIM</span>
            <h3>Yeni CV oluştur</h3>
            <p>Bilgilerini ekle, tasarımını seç ve önizlemeni anında gör.</p>
            <b>Başla <span>→</span></b>
          </button>
          <button className="feature-card" onClick={() => { setView("builder"); setTab("personal"); }}>
            <span className="feature-icon">▦</span><span className="eyebrow">TASARIM</span>
            <h3>Şablonları keşfet</h3>
            <p>Modern, minimal, klasik, yaratıcı ve kurumsal tasarımlar.</p>
            <b>Şablonlara git <span>→</span></b>
          </button>
          <button className="feature-card" onClick={() => setView("assistant")}>
            <span className="feature-icon">✧</span><span className="eyebrow">DESTEK</span>
            <h3>CV asistanına sor</h3>
            <p>Profil özeti, yetenekler ve başvurular hakkında destek al.</p>
            <b>Asistanı aç <span>→</span></b>
          </button>
        </div>

        <section className="dashboard-tip">
          <span>✦</span><div><b>Küçük bir ipucu</b><p>İş deneyimin olmasa bile okul projelerini, etkinliklerini ve becerilerini CV'ne ekleyebilirsin.</p></div>
        </section>
      </div>
    );
  }

  return (
    <div className="app-shell redesigned-app" data-theme={theme}>
      <aside className="app-sidebar">
        <a className="brand" href="#" onClick={e => { e.preventDefault(); setView("home"); }}>
          <span className="brand-mark">C</span><span>cv<span className="brand-light">studio</span></span>
        </a>

        <div className="sidebar-label">ÇALIŞMA ALANI</div>
        <nav className="sidebar-nav">
          {navItems.map(item => (
            <button
              key={item.id}
              className={view === item.id || (item.id === "templates" && view === "builder") ? "side-link active" : "side-link"}
              onClick={() => navigate(item.id)}
            >
              <span className="side-icon">{item.icon}</span>{item.label}
              {item.id === "builder" && <span className="side-arrow">›</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span>✦</span><b>CV'ni geliştirmeye hazır mısın?</b>
            <p>Asistanından destek alarak CV'ni güçlendir.</p>
            <button onClick={() => setView("assistant")}>Asistana git →</button>
          </div>
          <button className="theme-toggle" onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}>
            {theme === "dark" ? "☀ Açık görünüm" : "☾ Koyu görünüm"}
          </button>
          <div className="sidebar-user"><span className="user-avatar">C</span><div><b>CV Studio</b><small>Kişisel çalışma alanı</small></div></div>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div className="breadcrumb"><span>CV Studio</span><i>/</i><b>{navItems.find(x => x.id === view)?.label || "CV Oluştur"}</b></div>
          <div className="top-actions">
            <span className="secure"><i /> Otomatik önizleme</span>
            {view === "builder" && (
              <button className="primary" onClick={downloadPDF} disabled={busy}>
                {busy ? "Hazırlanıyor…" : "↓ PDF indir"}
              </button>
            )}
          </div>
        </header>

        <main className="workspace redesigned-workspace">
          {view === "home" && renderHome()}

          {view === "builder" && (
            <>
              <div className="page-heading">
                <div><span className="eyebrow">CV TASARIM STÜDYOSU</span><h1>CV oluşturucu</h1><p>Bilgilerini düzenle ve değişiklikleri anında önizle.</p></div>
                <div className="mode-switch">
                  <button className={mode === "student" ? "mode-option selected" : "mode-option"} onClick={() => changeMode("student")}>🎓 Öğrenci CV</button>
                  <button className={mode === "general" ? "mode-option selected" : "mode-option"} onClick={() => changeMode("general")}>💼 Genel CV</button>
                </div>
              </div>
              {renderEditor()}
            </>
          )}

          {view === "assistant" && (
            <div className="page-heading"><div><span className="eyebrow">AKILLI DESTEK</span><h1>CV asistanı</h1><p>CV hazırlarken takıldığın konularda yardım al.</p></div></div>
          )}
          {view === "assistant" && renderAssistant()}

          {view === "feedback" && (
            <div className="page-heading"><div><span className="eyebrow">BİZE ULAŞ</span><h1>Geri bildirim</h1><p>Önerilerin ve bildirimlerin CV Studio'yu geliştirmemize yardımcı olur.</p></div></div>
          )}
          {view === "feedback" && renderFeedback()}

          <footer className="site-footer">
            <span>CV Studio</span><span>Basit. Profesyonel. ATS dostu.</span><span className="founder">Kurucu: Yağız</span>
          </footer>
        </main>
      </div>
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
      if (!response.ok) throw new Error(data.error || "Kod geçersiz.");
      setAuthorized(true);
    } catch (err) {
      setError(err.message);
    }
  }

  async function adminRequest(path, method = "GET", body) {
    const response = await fetch(path, {
      method,
      headers: { "Content-Type": "application/json", "x-admin-password": password },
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
      const data = await adminRequest("/api/admin/feedback");
      setFeedbackItems(data.feedback || []);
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
      const feedback = await adminRequest("/api/admin/feedback");
      setFeedbackItems(feedback.feedback || []);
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
    const message = action === "revoke" ? "Bu kod iptal edilsin mi?" : "Bu kodun cihaz bağlantısı sıfırlansın mı?";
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
    minHeight: "100vh", background: "#0c1020", display: "flex",
    justifyContent: "center", alignItems: "center", padding: 20,
    fontFamily: "Arial, sans-serif", color: "#202938"
  };
  const cardStyle = {
    width: "100%", maxWidth: 480, background: "#fff", padding: 30,
    borderRadius: 18, boxShadow: "0 10px 35px rgba(0,0,0,.2)"
  };
  const inputStyle = {
    width: "100%", boxSizing: "border-box", padding: 13,
    border: "1px solid #cbd5e1", borderRadius: 9, fontSize: 15, margin: "12px 0"
  };
  const buttonStyle = {
    width: "100%", padding: 13, border: 0, borderRadius: 9,
    background: "#695cff", color: "#fff", fontWeight: 700,
    fontSize: 15, cursor: "pointer", marginTop: 8
  };

  if (checking) return <div style={pageStyle}>Erişim kontrol ediliyor…</div>;

  if (adminPage) {
    return (
      <div style={{ ...pageStyle, alignItems: "flex-start" }}>
        <div style={{ ...cardStyle, maxWidth: 850 }}>
          <h1>CV Studio Yönetim Paneli</h1>
          <p>Yönetici şifreni girerek erişim kodlarını yönetebilirsin.</p>
          <input type="password" placeholder="Yönetici şifresi" value={password} onChange={e => setPassword(e.target.value)} style={inputStyle} />
          <button style={buttonStyle} onClick={loadCodes} disabled={!password || loading}>
            {loading ? "Kontrol ediliyor…" : "Yönetici girişini doğrula"}
          </button>
          {adminError && <p style={{ color: "#dc2626" }}>{adminError}</p>}

          {adminVerified && (
            <>
              <hr style={{ margin: "25px 0" }} />
              <h2>Erişim kodları</h2>
              <button style={buttonStyle} onClick={generateCodes} disabled={loading}>50 yeni kod oluştur</button>
              {newCodes.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <h3>Yeni oluşturulan kodlar</h3>
                  <p>Kodları şimdi kopyalayıp güvenli bir yerde sakla.</p>
                  <textarea readOnly value={newCodes.join("\n")} style={{ ...inputStyle, minHeight: 200, fontFamily: "monospace" }} />
                  <button style={buttonStyle} onClick={() => navigator.clipboard.writeText(newCodes.join("\n"))}>Kodları kopyala</button>
                </div>
              )}
              <h2 style={{ marginTop: 30 }}>Mevcut kodlar</h2>
              <button style={{ ...buttonStyle, background: "#334155" }} onClick={loadCodes} disabled={loading}>Listeyi yenile</button>
              {codes.map(item => (
                <div key={item.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 14, marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <b>{item.is_bound ? "Kullanılmış" : "Kullanılmamış"}</b>
                    <div>{item.is_active ? "Aktif" : "İptal edilmiş"}</div>
                    <small>{item.activated_at || item.created_at || ""}</small>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button disabled={loading || !item.is_active} onClick={() => manageCode(item.id, "reset")}>Cihazı sıfırla</button>
                    <button disabled={loading || !item.is_active} onClick={() => manageCode(item.id, "revoke")}>İptal et</button>
                  </div>
                </div>
              ))}

              <hr style={{ margin: "30px 0" }} />
              <h2>Geri bildirimler</h2>
              <button style={buttonStyle} onClick={loadFeedback} disabled={feedbackLoading}>Geri bildirimleri yenile</button>
              <p>Toplam geri bildirim: <b>{feedbackItems.length}</b></p>
              {feedbackItems.map(item => (
                <div key={item.id} style={{ border: "1px solid #e2e8f0", borderRadius: 12, padding: 16, marginTop: 12 }}>
                  <b>{item.category}</b>
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.message}</p>
                  {item.contact && <p>İletişim: {item.contact}</p>}
                  <small>{item.created_at ? new Date(item.created_at).toLocaleString("tr-TR") : ""}</small>
                  <p><b>Durum: {item.status}</b></p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                    {["Yeni", "Okundu", "Çözüldü"].map(status => (
                      <button key={status} disabled={feedbackLoading || item.status === status} onClick={() => updateFeedbackStatus(item.id, status)}>{status}</button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
          <p style={{ marginTop: 25 }}><a href="/">CV Studio ana sayfasına dön</a></p>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div style={pageStyle}>
        <form onSubmit={login} style={cardStyle}>
          <div style={{ fontSize: 42, fontWeight: 800, color: "#695cff" }}>C</div>
          <h1>CV Studio</h1>
          <p>Devam etmek için sana verilen erişim kodunu gir.</p>
          <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="12 karakterli erişim kodu" maxLength={12} style={inputStyle} required />
          {error && <p style={{ color: "#dc2626" }}>{error}</p>}
          <button type="submit" style={buttonStyle} disabled={code.trim().length !== 12}>Giriş yap</button>
        </form>
      </div>
    );
  }

  return <CVBuilder />;
}

createRoot(document.getElementById("root")).render(<AppRouter />);
