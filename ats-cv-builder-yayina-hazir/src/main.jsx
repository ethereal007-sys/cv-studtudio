import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const initialCV = {
  personal: {
    fullName: "Ad Soyad",
    headline: "Hedef Pozisyon / Alan",
    email: "ornek@mail.com",
    phone: "+90 5xx xxx xx xx",
    city: "İstanbul, Türkiye",
    linkedin: "",
    website: "",
    summary: "",
  },
  student: {
    school: "",
    grade: "",
    department: "",
    expectedGraduation: "",
    objective: "",
  },
  education: [],
  experience: [],
  projects: [],
  activities: [],
  certificates: [],
  skills: [],
  languages: [],
};

const templates = [
  { id: "modern", name: "Modern", description: "İki sütunlu, fotoğraflı" },
  { id: "minimal", name: "Minimal", description: "Sade ve temiz" },
  { id: "classic", name: "Klasik", description: "Geleneksel görünüm" },
  { id: "creative", name: "Yaratıcı", description: "Renkli ve özgün" },
  { id: "corporate", name: "Kurumsal", description: "Profesyonel tasarım" },
];

const tabs = [
  { id: "personal", icon: "01", label: "Kişisel bilgiler" },
  { id: "education", icon: "02", label: "Eğitim" },
  { id: "experience", icon: "03", label: "Deneyim" },
  { id: "projects", icon: "04", label: "Projeler" },
  { id: "activities", icon: "05", label: "Aktiviteler" },
  { id: "certificates", icon: "06", label: "Sertifikalar" },
  { id: "skills", icon: "07", label: "Yetenekler" },
];

const emptyEntry = {
  education: {
    school: "",
    degree: "",
    department: "",
    startDate: "",
    endDate: "",
    description: "",
  },
  experience: {
    company: "",
    position: "",
    startDate: "",
    endDate: "",
    description: "",
  },
  projects: {
    name: "",
    role: "",
    date: "",
    description: "",
  },
  activities: {
    name: "",
    organization: "",
    date: "",
    description: "",
  },
  certificates: {
    name: "",
    institution: "",
    date: "",
  },
};

function Icon({ children }) {
  return <span className="nav-icon">{children}</span>;
}

function Field({
  label,
  value,
  onChange,
  placeholder = "",
  multiline = false,
  type = "text",
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea
          value={value || ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type={type}
          value={value || ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function CVBuilder() {
  const [cv, setCV] = useState(initialCV);
  const [view, setView] = useState("home");
  const [tab, setTab] = useState("personal");
  const [mode, setMode] = useState("student");
  const [template, setTemplate] = useState("modern");
  const [theme, setTheme] = useState(
    localStorage.getItem("cvstudio-theme") || "dark"
  );
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    {
      role: "assistant",
      content:
        "Merhaba! CV hazırlama konusunda sana yardımcı olabilirim. Hangi bölüm üzerinde çalışmak istiyorsun?",
    },
  ]);
  const [feedbackCategory, setFeedbackCategory] = useState("Hata bildirimi");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [feedbackResult, setFeedbackResult] = useState("");

  useEffect(() => {
    localStorage.setItem("cvstudio-theme", theme);
  }, [theme]);

  const updatePersonal = (key, value) => {
    setCV((old) => ({
      ...old,
      personal: { ...old.personal, [key]: value },
    }));
  };

  const updateStudent = (key, value) => {
    setCV((old) => ({
      ...old,
      student: { ...old.student, [key]: value },
    }));
  };

  const updateEntry = (section, index, key, value) => {
    setCV((old) => ({
      ...old,
      [section]: old[section].map((item, i) =>
        i === index ? { ...item, [key]: value } : item
      ),
    }));
  };

  const addEntry = (section) => {
    setCV((old) => ({
      ...old,
      [section]: [...old[section], { ...emptyEntry[section] }],
    }));
  };

  const removeEntry = (section, index) => {
    setCV((old) => ({
      ...old,
      [section]: old[section].filter((_, i) => i !== index),
    }));
  };

  const completion = useMemo(() => {
    const fields = [
      cv.personal.fullName,
      cv.personal.headline,
      cv.personal.email,
      cv.personal.phone,
      cv.personal.summary,
      cv.student.school,
      cv.education.length ? cv.education[0].school : "",
      cv.skills.length ? cv.skills.join("") : "",
    ];
    const filled = fields.filter((x) => String(x || "").trim()).length;
    return Math.round((filled / fields.length) * 100);
  }, [cv]);

  const atsScore = useMemo(() => {
    let score = 35;
    if (cv.personal.fullName) score += 10;
    if (cv.personal.email) score += 8;
    if (cv.personal.phone) score += 7;
    if (cv.personal.summary) score += 10;
    if (cv.education.length) score += 10;
    if (cv.experience.length) score += 8;
    if (cv.skills.length) score += 7;
    if (cv.projects.length) score += 5;
    return Math.min(score, 100);
  }, [cv]);

  const changeView = (next) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const downloadPDF = async () => {
    try {
      setBusy(true);
      const response = await fetch("/api/cv/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cv,
          mode,
          template,
          photo,
          fontSizes: {
            name: 26,
            headline: 15,
            section: 13,
            item: 12,
            body: 10,
            contact: 9,
          },
        }),
      });

      if (!response.ok) {
        throw new Error("PDF oluşturulamadı.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "CV.pdf";
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(error.message || "PDF indirilirken bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  };

  const handlePhoto = (file) => {
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      alert("Lütfen JPG veya PNG formatında fotoğraf seç.");
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      alert("Fotoğraf boyutu 3 MB'dan küçük olmalı.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => setPhoto(reader.result);
    reader.readAsDataURL(file);
  };

  const sendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatBusy) return;

    const message = chatInput.trim();
    setChatMessages((old) => [...old, { role: "user", content: message }]);
    setChatInput("");
    setChatBusy(true);

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, cv, mode }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Yanıt alınamadı.");

      setChatMessages((old) => [
        ...old,
        {
          role: "assistant",
          content: data.reply || data.message || "Yanıt oluşturuldu.",
        },
      ]);
    } catch (error) {
      setChatMessages((old) => [
        ...old,
        {
          role: "assistant",
          content: error.message || "Şu anda yanıt alınamadı.",
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  };

  const sendFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackMessage.trim()) {
      setFeedbackResult("Lütfen geri bildirim mesajını yaz.");
      return;
    }

    setBusy(true);
    setFeedbackResult("");

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: feedbackCategory,
          message: feedbackMessage,
          contact: feedbackContact,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gönderilemedi.");

      setFeedbackResult("Geri bildirimin başarıyla gönderildi.");
      setFeedbackMessage("");
      setFeedbackContact("");
    } catch (error) {
      setFeedbackResult(error.message || "Bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  };

  const navigateTab = (nextTab) => {
    setTab(nextTab);
    setView("builder");
  };

  const renderSidebar = () => (
    <aside className="app-sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark">C</div>
        <div>
          <strong>CV Studio</strong>
          <span>CAREER WORKSPACE</span>
        </div>
      </div>

      <div className="sidebar-label">ÇALIŞMA ALANI</div>

      <nav className="sidebar-nav">
        <button
          className={view === "home" ? "nav-item active" : "nav-item"}
          onClick={() => changeView("home")}
        >
          <Icon>⌂</Icon>
          <span>Ana sayfa</span>
        </button>

        <button
          className={view === "builder" ? "nav-item active" : "nav-item"}
          onClick={() => changeView("builder")}
        >
          <Icon>▤</Icon>
          <span>CV oluştur</span>
        </button>

        <button
          className={view === "templates" ? "nav-item active" : "nav-item"}
          onClick={() => changeView("templates")}
        >
          <Icon>▦</Icon>
          <span>Şablonlar</span>
        </button>
      </nav>

      <div className="sidebar-label">ARAÇLAR</div>

      <nav className="sidebar-nav">
        <button
          className={view === "assistant" ? "nav-item active" : "nav-item"}
          onClick={() => changeView("assistant")}
        >
          <Icon>✧</Icon>
          <span>CV asistanı</span>
          <small>AI</small>
        </button>

        <button
          className={view === "feedback" ? "nav-item active" : "nav-item"}
          onClick={() => changeView("feedback")}
        >
          <Icon>♧</Icon>
          <span>Geri bildirim</span>
        </button>
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-help">
          <div className="help-icon">?</div>
          <strong>Yardıma mı ihtiyacın var?</strong>
          <p>CV hazırlarken takıldığın yerde asistanı kullanabilirsin.</p>
          <button onClick={() => changeView("assistant")}>
            Asistana git →
          </button>
        </div>

        <button
          className="theme-switch"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          <span>{theme === "dark" ? "☀" : "☾"}</span>
          {theme === "dark" ? "Aydınlık görünüm" : "Koyu görünüm"}
        </button>

        <div className="sidebar-user">
          <div className="user-avatar">CV</div>
          <div>
            <strong>CV Studio</strong>
            <span>Kişisel çalışma alanı</span>
          </div>
        </div>
      </div>
    </aside>
  );

  const renderTopbar = () => (
    <header className="workspace-topbar">
      <div className="breadcrumb">
        <span>CV Studio</span>
        <b>/</b>
        <strong>
          {{
            home: "Ana sayfa",
            builder: "CV düzenleyici",
            templates: "Şablonlar",
            assistant: "CV asistanı",
            feedback: "Geri bildirim",
          }[view]}
        </strong>
      </div>

      <div className="topbar-right">
        <span className="save-status">
          <i /> Değişiklikler bu oturumda
        </span>
        <button className="topbar-download" onClick={downloadPDF} disabled={busy}>
          {busy ? "Hazırlanıyor..." : "↓ PDF indir"}
        </button>
      </div>
    </header>
  );

  const renderHome = () => (
    <div className="page-content home-page">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">KİŞİSEL ÇALIŞMA ALANIN</span>
          <h1>Merhaba, hoş geldin.</h1>
          <p>Profesyonel CV'ni hazırlamak için ihtiyacın olan her şey burada.</p>
        </div>
        <div className="welcome-date">
          <span>CV STUDIO</span>
          <strong>01</strong>
        </div>
      </div>

      <section className="home-hero">
        <div className="hero-content">
          <span className="hero-tag">
            <i /> YENİ NESİL CV OLUŞTURUCU
          </span>
          <h2>
            Geleceğini
            <br />
            <span>iyi bir CV ile</span> başlat.
          </h2>
          <p>
            Bilgilerini ekle, tasarımını seç ve profesyonel CV'ni birkaç
            adımda hazırla.
          </p>
          <button className="hero-button" onClick={() => changeView("builder")}>
            CV oluşturmaya başla <span>→</span>
          </button>
        </div>
        <div className="hero-visual">
          <div className="visual-glow" />
          <div className="visual-card visual-card-back">
            <div className="visual-line short" />
            <div className="visual-line" />
            <div className="visual-block" />
            <div className="visual-line" />
            <div className="visual-line short" />
          </div>
          <div className="visual-card visual-card-front">
            <div className="visual-profile">
              <div className="visual-avatar">CV</div>
              <div>
                <strong>Ad Soyad</strong>
                <span>Profesyonel CV</span>
              </div>
            </div>
            <div className="visual-line" />
            <div className="visual-line short" />
            <div className="visual-section">HAKKIMDA</div>
            <div className="visual-line" />
            <div className="visual-line" />
            <div className="visual-section">EĞİTİM</div>
            <div className="visual-line short" />
          </div>
          <div className="floating-badge">✦ Hazır tasarımlar</div>
        </div>
      </section>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon purple">▤</div>
          <span>CV tamamlanma</span>
          <strong>%{completion}</strong>
          <div className="stat-progress">
            <i style={{ width: `${completion}%` }} />
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon blue">◈</div>
          <span>ATS değerlendirmesi</span>
          <strong>{atsScore}/100</strong>
          <small>Mevcut CV bilgilerine göre</small>
        </div>
        <div className="stat-card">
          <div className="stat-icon pink">▦</div>
          <span>Kullanılabilir şablon</span>
          <strong>05</strong>
          <small>Farklı CV tasarımları</small>
        </div>
      </div>

      <div className="home-section-heading">
        <div>
          <span className="eyebrow">HIZLI ERİŞİM</span>
          <h2>Çalışma araçların</h2>
        </div>
      </div>

      <div className="quick-grid">
        <button className="quick-card" onClick={() => changeView("builder")}>
          <div className="quick-icon purple">✎</div>
          <strong>CV düzenleyici</strong>
          <p>Kişisel bilgilerini ekle ve CV'ni düzenle.</p>
          <span>Devam et →</span>
        </button>

        <button className="quick-card" onClick={() => changeView("templates")}>
          <div className="quick-icon blue">▦</div>
          <strong>Tasarım galerisi</strong>
          <p>Farklı CV tasarımlarını incele.</p>
          <span>Şablonları gör →</span>
        </button>

        <button className="quick-card" onClick={() => changeView("assistant")}>
          <div className="quick-icon pink">✧</div>
          <strong>CV asistanı</strong>
          <p>CV metinlerini geliştirmek için yardım al.</p>
          <span>Asistana git →</span>
        </button>
      </div>

      <div className="home-bottom">
        <div>
          <span className="eyebrow">BAŞLAMAYA HAZIR MISIN?</span>
          <h2>İlk adımını şimdi at.</h2>
          <p>Bilgilerini doldurarak kendi CV tasarımını oluşturmaya başla.</p>
        </div>
        <button className="primary" onClick={() => changeView("builder")}>
          Düzenleyiciyi aç →
        </button>
      </div>
    </div>
  );

  const renderEntryFields = (section, index, item) => {
    const configs = {
      education: [
        ["school", "Okul / Üniversite"],
        ["degree", "Derece"],
        ["department", "Bölüm"],
        ["startDate", "Başlangıç tarihi"],
        ["endDate", "Bitiş tarihi"],
        ["description", "Açıklama"],
      ],
      experience: [
        ["company", "Şirket / Kurum"],
        ["position", "Pozisyon"],
        ["startDate", "Başlangıç tarihi"],
        ["endDate", "Bitiş tarihi"],
        ["description", "Görev ve sorumluluklar"],
      ],
      projects: [
        ["name", "Proje adı"],
        ["role", "Rolün"],
        ["date", "Tarih"],
        ["description", "Proje açıklaması"],
      ],
      activities: [
        ["name", "Aktivite adı"],
        ["organization", "Kurum"],
        ["date", "Tarih"],
        ["description", "Açıklama"],
      ],
      certificates: [
        ["name", "Sertifika adı"],
        ["institution", "Veren kurum"],
        ["date", "Tarih"],
      ],
    };

    return (
      <div className="entry" key={`${section}-${index}`}>
        <div className="entry-head">
          <strong>
            {configs[section][0][1]} {index + 1}
          </strong>
          <button
            className="remove"
            onClick={() => removeEntry(section, index)}
          >
            Kaldır
          </button>
        </div>
        <div className="form-grid">
          {configs[section].map(([key, label]) => (
            <Field
              key={key}
              label={label}
              value={item[key]}
              multiline={key === "description"}
              onChange={(value) =>
                updateEntry(section, index, key, value)
              }
            />
          ))}
        </div>
      </div>
    );
  };

  const renderBuilderForm = () => {
    if (tab === "personal") {
      return (
        <>
          <SectionHeading
            eyebrow="ADIM 01"
            title="Kişisel bilgilerin"
            description="CV üzerinde görünmesini istediğin temel bilgileri gir."
          />

          <div className="form-grid">
            <Field
              label="Ad soyad"
              value={cv.personal.fullName}
              onChange={(v) => updatePersonal("fullName", v)}
            />
            <Field
              label="Hedef pozisyon"
              value={cv.personal.headline}
              onChange={(v) => updatePersonal("headline", v)}
            />
            <Field
              label="E-posta"
              value={cv.personal.email}
              onChange={(v) => updatePersonal("email", v)}
            />
            <Field
              label="Telefon"
              value={cv.personal.phone}
              onChange={(v) => updatePersonal("phone", v)}
            />
            <Field
              label="Şehir"
              value={cv.personal.city}
              onChange={(v) => updatePersonal("city", v)}
            />
            <Field
              label="LinkedIn"
              value={cv.personal.linkedin}
              onChange={(v) => updatePersonal("linkedin", v)}
            />
            <Field
              label="Web sitesi"
              value={cv.personal.website}
              onChange={(v) => updatePersonal("website", v)}
            />
            <Field
              label="Hakkımda"
              multiline
              value={cv.personal.summary}
              onChange={(v) => updatePersonal("summary", v)}
            />
          </div>

          {mode === "student" && (
            <>
              <div className="form-divider" />
              <SectionHeading
                eyebrow="ÖĞRENCİ BİLGİLERİ"
                title="Eğitim durumun"
                description="Öğrenci CV'si için okul ve bölüm bilgilerini ekle."
              />
              <div className="form-grid">
                <Field
                  label="Okul adı"
                  value={cv.student.school}
                  onChange={(v) => updateStudent("school", v)}
                />
                <Field
                  label="Sınıf"
                  value={cv.student.grade}
                  onChange={(v) => updateStudent("grade", v)}
                />
                <Field
                  label="Alan / Bölüm"
                  value={cv.student.department}
                  onChange={(v) => updateStudent("department", v)}
                />
                <Field
                  label="Mezuniyet tarihi"
                  value={cv.student.expectedGraduation}
                  onChange={(v) => updateStudent("expectedGraduation", v)}
                />
                <Field
                  label="Kariyer hedefi"
                  multiline
                  value={cv.student.objective}
                  onChange={(v) => updateStudent("objective", v)}
                />
              </div>
            </>
          )}

          <div className="form-divider" />
          <SectionHeading
            eyebrow="PROFİL FOTOĞRAFI"
            title="Fotoğrafını ekle"
            description="JPG veya PNG formatında, en fazla 3 MB."
          />
          <div className="photo-upload">
            {photo ? (
              <img src={photo} alt="CV profil fotoğrafı" />
            ) : (
              <div className="photo-placeholder">＋</div>
            )}
            <div>
              <strong>Profil fotoğrafı</strong>
              <p>Fotoğrafını seçerek CV önizlemesine ekleyebilirsin.</p>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => handlePhoto(e.target.files?.[0])}
              />
            </div>
          </div>
        </>
      );
    }

    if (tab === "skills") {
      return (
        <>
          <SectionHeading
            eyebrow="ADIM 07"
            title="Yetenekler ve diller"
            description="Sahip olduğun becerileri ve bildiğin dilleri ekle."
          />

          <label className="field">
            <span>Yetenekler</span>
            <textarea
              value={cv.skills.join(", ")}
              placeholder="Örn. Takım çalışması, iletişim, problem çözme"
              onChange={(e) =>
                setCV((old) => ({
                  ...old,
                  skills: e.target.value
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                }))
              }
            />
            <small>Yetenekleri virgülle ayırarak yazabilirsin.</small>
          </label>

          <div className="form-divider" />
          <SectionHeading
            eyebrow="YABANCI DİLLER"
            title="Dil bilgisi"
            action={
              <button
                className="small-action"
                onClick={() =>
                  setCV((old) => ({
                    ...old,
                    languages: [...old.languages, { name: "", level: "Orta" }],
                  }))
                }
              >
                + Dil ekle
              </button>
            }
          />

          {cv.languages.map((language, index) => (
            <div className="language-row" key={index}>
              <Field
                label="Dil"
                value={language.name}
                onChange={(value) =>
                  setCV((old) => ({
                    ...old,
                    languages: old.languages.map((item, i) =>
                      i === index ? { ...item, name: value } : item
                    ),
                  }))
                }
              />
              <label className="field">
                <span>Seviye</span>
                <select
                  value={language.level}
                  onChange={(e) =>
                    setCV((old) => ({
                      ...old,
                      languages: old.languages.map((item, i) =>
                        i === index
                          ? { ...item, level: e.target.value }
                          : item
                      ),
                    }))
                  }
                >
                  <option>Başlangıç</option>
                  <option>Orta</option>
                  <option>İyi</option>
                  <option>İleri</option>
                  <option>Anadil</option>
                </select>
              </label>
              <button
                className="remove"
                onClick={() =>
                  setCV((old) => ({
                    ...old,
                    languages: old.languages.filter((_, i) => i !== index),
                  }))
                }
              >
                Sil
              </button>
            </div>
          ))}
        </>
      );
    }

    const sectionNames = {
      education: ["Eğitim geçmişi", "Okul ve eğitim bilgilerini ekle."],
      experience: ["İş deneyimleri", "İş ve staj deneyimlerini ekle."],
      projects: ["Projelerin", "Yaptığın projeleri ve çalışmalarını ekle."],
      activities: ["Aktiviteler", "Katıldığın etkinlikleri ve faaliyetleri ekle."],
      certificates: ["Sertifikaların", "Sahip olduğun sertifikaları ekle."],
    };

    const [title, description] = sectionNames[tab];

    return (
      <>
        <SectionHeading
          eyebrow="CV BİLGİLERİ"
          title={title}
          description={description}
          action={
            <button className="small-action" onClick={() => addEntry(tab)}>
              + Yeni ekle
            </button>
          }
        />
        {cv[tab].length === 0 ? (
          <div className="empty-state">
            <div>＋</div>
            <strong>Henüz bir kayıt eklemedin.</strong>
            <p>Başlamak için aşağıdaki butonu kullan.</p>
            <button className="primary" onClick={() => addEntry(tab)}>
              İlk kaydı ekle
            </button>
          </div>
        ) : (
          cv[tab].map((item, index) =>
            renderEntryFields(tab, index, item)
          )
        )}
        <button className="add-button" onClick={() => addEntry(tab)}>
          + Yeni kayıt ekle
        </button>
      </>
    );
  };

  const renderPreviewSection = (title, children) => {
    if (!children) return null;
    return (
      <section className="cv-section">
        <h3>{title}</h3>
        {children}
      </section>
    );
  };

  const renderCVPreview = () => {
    const p = cv.personal;
    const sidebar = (
      <aside className="cv-sidebar">
        <div className="cv-profile-photo">
          {photo ? (
            <img src={photo} alt="Profil" />
          ) : (
            <div className="cv-photo-placeholder">Fotoğraf</div>
          )}
        </div>
        <h1>{p.fullName || "Ad Soyad"}</h1>
        <div className="cv-headline">{p.headline}</div>
        <div className="cv-sidebar-contact">
          {[p.email, p.phone, p.city, p.linkedin, p.website]
            .filter(Boolean)
            .map((value, i) => (
              <p key={i}>{value}</p>
            ))}
        </div>
        {renderPreviewSection(
          "YETENEKLER",
          <div className="cv-skills">
            {cv.skills.map((skill, i) => (
              <span key={i}>{skill}</span>
            ))}
          </div>
        )}
        {renderPreviewSection(
          "DİLLER",
          cv.languages.map((language, i) => (
            <div className="cv-language" key={i}>
              <b>{language.name}</b>
              <span>{language.level}</span>
            </div>
          ))
        )}
      </aside>
    );

    const main = (
      <main className="cv-main">
        {renderPreviewSection(
          "HAKKIMDA",
          <p>{p.summary || "Kendinden kısaca bahset."}</p>
        )}
        {mode === "student" &&
          renderPreviewSection(
            "ÖĞRENCİ BİLGİLERİ",
            <>
              <p>{cv.student.school}</p>
              <p>{cv.student.department}</p>
              <p>{cv.student.grade}</p>
              <p>{cv.student.objective}</p>
            </>
          )}
        {renderPreviewSection(
          "EĞİTİM",
          cv.education.map((item, i) => (
            <div className="cv-item" key={i}>
              <b>{item.school}</b>
              <div>{item.degree} {item.department}</div>
              <div className="cv-meta">
                {item.startDate} {item.endDate && `- ${item.endDate}`}
              </div>
              <p>{item.description}</p>
            </div>
          ))
        )}
        {renderPreviewSection(
          "DENEYİM",
          cv.experience.map((item, i) => (
            <div className="cv-item" key={i}>
              <b>{item.position}</b>
              <div>{item.company}</div>
              <div className="cv-meta">
                {item.startDate} {item.endDate && `- ${item.endDate}`}
              </div>
              <p>{item.description}</p>
            </div>
          ))
        )}
        {renderPreviewSection(
          "PROJELER",
          cv.projects.map((item, i) => (
            <div className="cv-item" key={i}>
              <b>{item.name}</b>
              <div className="cv-meta">{item.role} {item.date}</div>
              <p>{item.description}</p>
            </div>
          ))
        )}
        {renderPreviewSection(
          "AKTİVİTELER",
          cv.activities.map((item, i) => (
            <div className="cv-item" key={i}>
              <b>{item.name}</b>
              <div>{item.organization}</div>
              <p>{item.description}</p>
            </div>
          ))
        )}
        {renderPreviewSection(
          "SERTİFİKALAR",
          cv.certificates.map((item, i) => (
            <div className="cv-item" key={i}>
              <b>{item.name}</b>
              <div>{item.institution}</div>
              <div className="cv-meta">{item.date}</div>
            </div>
          ))
        )}
      </main>
    );

    if (template === "minimal" || template === "classic") {
      return (
        <div className="paper cv-single-column" data-template={template}>
          <header className="cv-single-header">
            <h1>{p.fullName || "Ad Soyad"}</h1>
            <div className="cv-headline">{p.headline}</div>
            <div className="cv-contact">
              {[p.email, p.phone, p.city, p.linkedin, p.website]
                .filter(Boolean)
                .join("  •  ")}
            </div>
          </header>
          <div className="cv-single-content">
            {main}
            {renderPreviewSection(
              "YETENEKLER",
              <div className="cv-skills">
                {cv.skills.map((x, i) => <span key={i}>{x}</span>)}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (template === "creative") {
      return (
        <div className="paper cv-creative-layout" data-template={template}>
          <header className="cv-creative-header">
            {photo && <img src={photo} alt="Profil" />}
            <div>
              <h1>{p.fullName || "Ad Soyad"}</h1>
              <div className="cv-headline">{p.headline}</div>
              <div className="cv-contact">
                {[p.email, p.phone, p.city].filter(Boolean).join(" • ")}
              </div>
            </div>
          </header>
          <div className="cv-creative-body">{main}</div>
        </div>
      );
    }

    return (
      <div className="paper cv-two-column" data-template={template}>
        {sidebar}
        {main}
      </div>
    );
  };

  const renderBuilder = () => (
    <div className="page-content builder-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">CV ÇALIŞMA ALANI</span>
          <h1>CV düzenleyici</h1>
          <p>Bilgilerini düzenle, tasarımını seç ve CV'ni önizle.</p>
        </div>
        <button className="primary" onClick={downloadPDF} disabled={busy}>
          {busy ? "Hazırlanıyor..." : "↓ PDF olarak indir"}
        </button>
      </div>

      <div className="builder-mode">
        <span>CV türü</span>
        <button
          className={mode === "student" ? "mode-option selected" : "mode-option"}
          onClick={() => setMode("student")}
        >
          Öğrenci CV'si
        </button>
        <button
          className={mode === "general" ? "mode-option selected" : "mode-option"}
          onClick={() => setMode("general")}
        >
          Genel CV
        </button>
      </div>

      <div className="builder-layout">
        <section className="editor-panel">
          <div className="editor-panel-heading">
            <div>
              <span className="eyebrow">DÜZENLEME</span>
              <h2>CV bilgilerin</h2>
            </div>
            <span className="step-count">{tabs.findIndex((x) => x.id === tab) + 1} / 7</span>
          </div>

          <nav className="editor-tabs">
            {tabs.map((item) => (
              <button
                key={item.id}
                className={tab === item.id ? "editor-tab active" : "editor-tab"}
                onClick={() => setTab(item.id)}
              >
                <span>{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>

          <div className="editor-form">{renderBuilderForm()}</div>

          <div className="editor-footer">
            <span><i className="check">✓</i> Bilgilerin düzenlenebilir.</span>
            <button
              className="next"
              onClick={() => {
                const index = tabs.findIndex((x) => x.id === tab);
                setTab(tabs[(index + 1) % tabs.length].id);
              }}
            >
              Sonraki bölüm →
            </button>
          </div>
        </section>

        <section className="preview-area">
          <div className="preview-toolbar">
            <div>
              <span className="eyebrow">CANLI GÖRÜNÜM</span>
              <h2>CV önizlemesi</h2>
            </div>
            <span className="ats-pill">ATS {atsScore}/100</span>
          </div>

          <div className="template-picker">
            <div className="template-picker-heading">
              <strong>CV tasarımı</strong>
              <button onClick={() => changeView("templates")}>Tümünü gör →</button>
            </div>
            <div className="template-options">
              {templates.map((item) => (
                <button
                  key={item.id}
                  className={
                    template === item.id
                      ? "template-option selected"
                      : "template-option"
                  }
                  onClick={() => setTemplate(item.id)}
                >
                  <span className="template-symbol">▤</span>
                  <b>{item.name}</b>
                </button>
              ))}
            </div>
          </div>

          <div className="paper-wrap">{renderCVPreview()}</div>
          <div className="preview-note">
            <span>ⓘ</span>
            <p>Bu alan CV'nin canlı önizlemesidir. Yaptığın değişiklikler burada görünür.</p>
          </div>
        </section>
      </div>
    </div>
  );

  const renderTemplates = () => (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">TASARIM GALERİSİ</span>
          <h1>CV şablonları</h1>
          <p>İhtiyacına uygun tasarımı seç ve CV'nde kullan.</p>
        </div>
      </div>

      <div className="template-gallery">
        {templates.map((item, index) => (
          <button
            className={
              template === item.id
                ? "gallery-card selected"
                : "gallery-card"
            }
            key={item.id}
            onClick={() => {
              setTemplate(item.id);
              setView("builder");
            }}
          >
            <div className={`gallery-preview gallery-${item.id}`}>
              <div className="gallery-sheet">
                <div className="gallery-sheet-top" />
                <div className="gallery-sheet-lines">
                  <i /><i /><i /><i /><i />
                </div>
              </div>
            </div>
            <div className="gallery-card-info">
              <div>
                <strong>{item.name}</strong>
                <p>{item.description}</p>
              </div>
              <span>{template === item.id ? "✓ Seçili" : "Seç →"}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const renderAssistant = () => (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">AKILLI YARDIMCI</span>
          <h1>CV asistanı</h1>
          <p>CV hazırlarken sorularını sorabilir ve metinlerin hakkında yardım alabilirsin.</p>
        </div>
      </div>

      <div className="assistant-layout">
        <div className="assistant-intro">
          <div className="assistant-big-icon">✧</div>
          <h2>CV'ni birlikte geliştirelim.</h2>
          <p>
            Kendini tanıtma metni, yetenekler, eğitim bilgileri ve CV
            düzeni hakkında sorularını yazabilirsin.
          </p>
          <div className="suggestion-list">
            <button onClick={() => setChatInput("Hakkımda bölümünü nasıl yazmalıyım?")}>
              Hakkımda bölümünü nasıl yazmalıyım?
            </button>
            <button onClick={() => setChatInput("Öğrenci CV'sinde hangi bilgiler olmalı?")}>
              Öğrenci CV'sinde neler olmalı?
            </button>
            <button onClick={() => setChatInput("CV'mi nasıl daha profesyonel yapabilirim?")}>
              CV'mi nasıl geliştirebilirim?
            </button>
          </div>
        </div>

        <div className="assistant-chat">
          <div className="assistant-chat-heading">
            <div className="assistant-avatar">✧</div>
            <div>
              <strong>CV Studio Asistanı</strong>
              <span>Yardım için hazır</span>
            </div>
          </div>

          <div className="ai-chat-messages">
            {chatMessages.map((message, index) => (
              <div
                className={
                  message.role === "user"
                    ? "ai-message user-message"
                    : "ai-message assistant-message"
                }
                key={index}
              >
                <span className="message-author">
                  {message.role === "user" ? "Sen" : "Asistan"}
                </span>
                <p>{message.content}</p>
              </div>
            ))}
            {chatBusy && <div className="typing">Yanıt hazırlanıyor...</div>}
          </div>

          <form className="ai-chat-form" onSubmit={sendChat}>
            <textarea
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Mesajını buraya yaz..."
              rows="2"
            />
            <button className="ai-send" disabled={chatBusy}>
              Gönder →
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  const renderFeedback = () => (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">KULLANICI DESTEĞİ</span>
          <h1>Geri bildirim</h1>
          <p>Karşılaştığın hataları veya geliştirme önerilerini bize ilet.</p>
        </div>
      </div>

      <div className="feedback-layout">
        <div className="feedback-info">
          <div className="feedback-illustration">✉</div>
          <h2>Fikrini bizimle paylaş.</h2>
          <p>
            Bildirimlerin CV Studio'yu geliştirmemize yardımcı olur.
            Yaşadığın sorunları mümkün olduğunca açıklayıcı yazabilirsin.
          </p>
          <div className="feedback-points">
            <span>✓ Hata bildirimleri</span>
            <span>✓ Tasarım önerileri</span>
            <span>✓ Yeni özellik istekleri</span>
          </div>
        </div>

        <form className="feedback-form" onSubmit={sendFeedback}>
          <SectionHeading
            eyebrow="BİLDİRİM FORMU"
            title="Mesajını gönder"
            description="Formu doldurup gönder butonuna bas."
          />
          <label className="field">
            <span>Bildirim türü</span>
            <select
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value)}
            >
              <option>Hata bildirimi</option>
              <option>Öneri</option>
              <option>Yeni özellik isteği</option>
              <option>Diğer</option>
            </select>
          </label>
          <Field
            label="Mesajın"
            multiline
            value={feedbackMessage}
            placeholder="Karşılaştığın durumu veya önerini anlat..."
            onChange={setFeedbackMessage}
          />
          <Field
            label="İletişim bilgisi (isteğe bağlı)"
            value={feedbackContact}
            placeholder="E-posta adresin"
            onChange={setFeedbackContact}
          />
          <button className="primary" disabled={busy}>
            {busy ? "Gönderiliyor..." : "Geri bildirimi gönder →"}
          </button>
          {feedbackResult && <p className="feedback-result">{feedbackResult}</p>}
        </form>
      </div>
    </div>
  );

  return (
    <div className="app-shell" data-theme={theme}>
      {renderSidebar()}
      <main className="main-workspace">
        {renderTopbar()}
        {view === "home" && renderHome()}
        {view === "builder" && renderBuilder()}
        {view === "templates" && renderTemplates()}
        {view === "assistant" && renderAssistant()}
        {view === "feedback" && renderFeedback()}

        <footer className="site-footer">
          <span>CV Studio</span>
          <span>Profesyonel CV hazırlama platformu</span>
          <span className="founder">Kurucu: Yağız</span>
        </footer>
      </main>
    </div>
  );
}

function AppRouter() {
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [accessCode, setAccessCode] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  useEffect(() => {
    fetch("/api/access/status")
      .then((response) => response.json())
      .then((data) => {
        if (data.authorized || data.loggedIn || data.valid) {
          setAuthorized(true);
        }
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const login = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");

    try {
      const response = await fetch("/api/access/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: accessCode }),
      });

      const data = await response.json();

      if (!response.ok || data.success === false || data.valid === false) {
        throw new Error(data.error || data.message || "Erişim kodu geçersiz.");
      }

      setAuthorized(true);
    } catch (error) {
      setLoginError(error.message || "Giriş yapılamadı.");
    } finally {
      setLoginBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="brand-mark">C</div>
          <h2>CV Studio</h2>
          <p>Çalışma alanın hazırlanıyor...</p>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={login}>
          <div className="brand-mark">C</div>
          <span className="eyebrow">CV STUDIO WORKSPACE</span>
          <h1>Hoş geldin.</h1>
          <p>Devam etmek için erişim kodunu gir.</p>
          <label className="field">
            <span>Erişim kodu</span>
            <input
              value={accessCode}
              onChange={(e) => setAccessCode(e.target.value)}
              placeholder="Erişim kodunu yaz"
              autoComplete="off"
            />
          </label>
          {loginError && <p className="login-error">{loginError}</p>}
          <button className="primary" disabled={loginBusy}>
            {loginBusy ? "Kontrol ediliyor..." : "Giriş yap →"}
          </button>
        </form>
      </div>
    );
  }

  return <CVBuilder />;
}

createRoot(document.getElementById("root")).render(<AppRouter />);
