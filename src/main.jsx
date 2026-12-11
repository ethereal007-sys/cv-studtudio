
import React, { useEffect, useMemo, useState } from "react";
import AdminPanel from "./AdminPanel.jsx";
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
  { id: "modern", name: "Modern", description: "Fotoğraflı, lacivert yan panelli tasarım" },
  { id: "minimal", name: "Minimal", description: "Bol boşluklu, sade ve zarif tasarım" },
  { id: "classic", name: "Klasik", description: "Geleneksel, düzenli ve ciddi tasarım" },
  { id: "creative", name: "Yaratıcı", description: "Renkli, enerjik ve özgün tasarım" },
  { id: "corporate", name: "Kurumsal", description: "Profesyonel ve dengeli iki sütunlu tasarım" },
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
  education: { school: "", degree: "", department: "", startDate: "", endDate: "", description: "" },
  experience: { company: "", position: "", startDate: "", endDate: "", description: "" },
  projects: { name: "", role: "", date: "", description: "" },
  activities: { name: "", organization: "", date: "", description: "" },
  certificates: { name: "", institution: "", date: "" },
};

function Icon({ children }) {
  return <span className="nav-icon">{children}</span>;
}

function Field({ label, value, onChange, placeholder = "", multiline = false, type = "text" }) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type={type} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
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
  const [theme, setTheme] = useState(() => localStorage.getItem("cvstudio-theme") || "dark");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: "assistant", content: "Merhaba! CV hazırlama konusunda sana yardımcı olabilirim. Hangi bölüm üzerinde çalışmak istiyorsun?" },
  ]);
  const [feedbackCategory, setFeedbackCategory] = useState("Hata bildirimi");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [feedbackResult, setFeedbackResult] = useState("");

  useEffect(() => {
    localStorage.setItem("cvstudio-theme", theme);
  }, [theme]);

  const updatePersonal = (key, value) => {
    setCV((old) => ({ ...old, personal: { ...old.personal, [key]: value } }));
  };

  const updateStudent = (key, value) => {
    setCV((old) => ({ ...old, student: { ...old.student, [key]: value } }));
  };

  const updateEntry = (section, index, key, value) => {
    setCV((old) => ({
      ...old,
      [section]: old[section].map((item, i) => i === index ? { ...item, [key]: value } : item),
    }));
  };

  const addEntry = (section) => {
    setCV((old) => ({ ...old, [section]: [...old[section], { ...emptyEntry[section] }] }));
  };

  const removeEntry = (section, index) => {
    setCV((old) => ({ ...old, [section]: old[section].filter((_, i) => i !== index) }));
  };

  const completion = useMemo(() => {
    const fields = [
      cv.personal.fullName, cv.personal.headline, cv.personal.email,
      cv.personal.phone, cv.personal.summary, cv.student.school,
      cv.education.length ? cv.education[0].school : "",
      cv.skills.length ? cv.skills.join("") : "",
    ];
    return Math.round((fields.filter((x) => String(x || "").trim()).length / fields.length) * 100);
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
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      alert(error.message || "PDF indirilirken bir hata oluştu.");
    } finally {
      setBusy(false);
    }
  };

  const downloadDOCX = async () => {
    try {
      setBusy(true);

      const response = await fetch("/api/cv/docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cv, mode }),
      });

      if (!response.ok) {
        let message = "Word dosyası oluşturulamadı.";

        try {
          const data = await response.json();
          message = data.error || data.message || message;
        } catch {}

        throw new Error(message);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "CV.docx";
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      alert(error.message || "Word indirilirken hata oluştu.");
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
      setChatMessages((old) => [...old, {
        role: "assistant",
        content: data.reply || data.message || "Yanıt oluşturuldu.",
      }]);
    } catch (error) {
      setChatMessages((old) => [...old, {
        role: "assistant",
        content: error.message || "Şu anda yanıt alınamadı.",
      }]);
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
        body: JSON.stringify({ category: feedbackCategory, message: feedbackMessage, contact: feedbackContact }),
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

  const renderSidebar = () => (
    <aside className="app-sidebar">
      <div className="sidebar-brand">
        <div className="brand-mark">C</div>
        <div><strong>CV Studio</strong><span>CAREER WORKSPACE</span></div>
      </div>
      <div className="sidebar-label">ÇALIŞMA ALANI</div>
      <nav className="sidebar-nav">
        {[
          ["home", "⌂", "Ana sayfa"],
          ["builder", "▤", "CV oluştur"],
          ["templates", "▦", "Şablonlar"],
        ].map(([id, icon, label]) => (
          <button key={id} className={view === id ? "nav-item active" : "nav-item"} onClick={() => changeView(id)}>
            <Icon>{icon}</Icon><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-label">ARAÇLAR</div>
      <nav className="sidebar-nav">
        <button className={view === "assistant" ? "nav-item active" : "nav-item"} onClick={() => changeView("assistant")}>
          <Icon>✧</Icon><span>CV asistanı</span><small>AI</small>
        </button>
        <button className={view === "feedback" ? "nav-item active" : "nav-item"} onClick={() => changeView("feedback")}>
          <Icon>♧</Icon><span>Geri bildirim</span>
        </button>
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-help">
          <div className="help-icon">?</div>
          <strong>Yardıma mı ihtiyacın var?</strong>
          <p>CV hazırlarken takıldığın yerde asistanı kullanabilirsin.</p>
          <button onClick={() => changeView("assistant")}>Asistana git →</button>
        </div>
        <button className="theme-switch" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          <span>{theme === "dark" ? "☀" : "☾"}</span>
          {theme === "dark" ? "Aydınlık görünüm" : "Koyu görünüm"}
        </button>
        <div className="sidebar-user">
          <div className="user-avatar">CV</div>
          <div><strong>CV Studio</strong><span>Kişisel çalışma alanı</span></div>
        </div>
      </div>
    </aside>
  );

  const renderTopbar = () => (
    <header className="workspace-topbar">
      <div className="breadcrumb">
        <span>CV Studio</span>
        <b>/</b>
        <strong>{{
          home: "Ana sayfa",
          builder: "CV düzenleyici",
          templates: "Şablonlar",
          assistant: "CV asistanı",
          feedback: "Geri bildirim",
        }[view]}</strong>
      </div>

      <div className="topbar-right">
        <span className="save-status">
          <i /> Değişiklikler bu oturumda
        </span>

        <button
          className="topbar-download"
          onClick={downloadPDF}
          disabled={busy}
        >
          {busy ? "Hazırlanıyor..." : "↓ PDF indir"}
        </button>

        <button
          className="topbar-download"
          onClick={downloadDOCX}
          disabled={busy}
        >
          {busy ? "Hazırlanıyor..." : "↓ Word indir"}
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
        <div className="welcome-date"><span>CV STUDIO</span><strong>01</strong></div>
      </div>
      <section className="home-hero">
        <div className="hero-content">
          <span className="hero-tag"><i /> YENİ NESİL CV OLUŞTURUCU</span>
          <h2>Geleceğini<br /><span>iyi bir CV ile</span> başlat.</h2>
          <p>Bilgilerini ekle, tasarımını seç ve profesyonel CV'ni birkaç adımda hazırla.</p>
          <button className="hero-button" onClick={() => changeView("builder")}>CV oluşturmaya başla <span>→</span></button>
        </div>
        <div className="hero-visual">
          <div className="visual-glow" />
          <div className="visual-card visual-card-back">
            <div className="visual-line short" /><div className="visual-line" /><div className="visual-block" /><div className="visual-line" /><div className="visual-line short" />
          </div>
          <div className="visual-card visual-card-front">
            <div className="visual-profile"><div className="visual-avatar">CV</div><div><strong>Ad Soyad</strong><span>Profesyonel CV</span></div></div>
            <div className="visual-line" /><div className="visual-line short" />
            <div className="visual-section">HAKKIMDA</div><div className="visual-line" /><div className="visual-line" />
            <div className="visual-section">EĞİTİM</div><div className="visual-line short" />
          </div>
          <div className="floating-badge">✦ Hazır tasarımlar</div>
        </div>
      </section>
      <div className="stats-grid">
        <div className="stat-card"><div className="stat-icon purple">▤</div><span>CV tamamlanma</span><strong>%{completion}</strong><div className="stat-progress"><i style={{ width: `${completion}%` }} /></div></div>
        <div className="stat-card"><div className="stat-icon blue">◈</div><span>ATS değerlendirmesi</span><strong>{atsScore}/100</strong><small>Mevcut CV bilgilerine göre</small></div>
        <div className="stat-card"><div className="stat-icon pink">▦</div><span>Kullanılabilir şablon</span><strong>05</strong><small>Farklı CV tasarımları</small></div>
      </div>
      <div className="home-section-heading"><div><span className="eyebrow">HIZLI ERİŞİM</span><h2>Çalışma araçların</h2></div></div>
      <div className="quick-grid">
        <button className="quick-card" onClick={() => changeView("builder")}><div className="quick-icon purple">✎</div><strong>CV düzenleyici</strong><p>Kişisel bilgilerini ekle ve CV'ni düzenle.</p><span>Devam et →</span></button>
        <button className="quick-card" onClick={() => changeView("templates")}><div className="quick-icon blue">▦</div><strong>Tasarım galerisi</strong><p>Farklı CV tasarımlarını incele.</p><span>Şablonları gör →</span></button>
        <button className="quick-card" onClick={() => changeView("assistant")}><div className="quick-icon pink">✧</div><strong>CV asistanı</strong><p>CV metinlerini geliştirmek için yardım al.</p><span>Asistana git →</span></button>
      </div>
      <div className="home-bottom">
        <div><span className="eyebrow">BAŞLAMAYA HAZIR MISIN?</span><h2>İlk adımını şimdi at.</h2><p>Bilgilerini doldurarak kendi CV tasarımını oluşturmaya başla.</p></div>
        <button className="primary" onClick={() => changeView("builder")}>Düzenleyiciyi aç →</button>
      </div>
    </div>
  );

  const renderEntryFields = (section, index, item) => {
    const configs = {
      education: [["school", "Okul / Üniversite"], ["degree", "Derece"], ["department", "Bölüm"], ["startDate", "Başlangıç tarihi"], ["endDate", "Bitiş tarihi"], ["description", "Açıklama"]],
      experience: [["company", "Şirket / Kurum"], ["position", "Pozisyon"], ["startDate", "Başlangıç tarihi"], ["endDate", "Bitiş tarihi"], ["description", "Görev ve sorumluluklar"]],
      projects: [["name", "Proje adı"], ["role", "Rolün"], ["date", "Tarih"], ["description", "Proje açıklaması"]],
      activities: [["name", "Aktivite adı"], ["organization", "Kurum"], ["date", "Tarih"], ["description", "Açıklama"]],
      certificates: [["name", "Sertifika adı"], ["institution", "Veren kurum"], ["date", "Tarih"]],
    };
    return (
      <div className="entry" key={`${section}-${index}`}>
        <div className="entry-head"><strong>{configs[section][0][1]} {index + 1}</strong><button className="remove" onClick={() => removeEntry(section, index)}>Kaldır</button></div>
        <div className="form-grid">
          {configs[section].map(([key, label]) => (
            <Field key={key} label={label} value={item[key]} multiline={key === "description"} onChange={(value) => updateEntry(section, index, key, value)} />
          ))}
        </div>
      </div>
    );
  };

  const renderBuilderForm = () => {
    if (tab === "personal") {
      return (
        <>
          <SectionHeading eyebrow="ADIM 01" title="Kişisel bilgilerin" description="CV üzerinde görünmesini istediğin temel bilgileri gir." />
          <div className="form-grid">
            <Field label="Ad soyad" value={cv.personal.fullName} onChange={(v) => updatePersonal("fullName", v)} />
            <Field label="Hedef pozisyon" value={cv.personal.headline} onChange={(v) => updatePersonal("headline", v)} />
            <Field label="E-posta" value={cv.personal.email} onChange={(v) => updatePersonal("email", v)} />
            <Field label="Telefon" value={cv.personal.phone} onChange={(v) => updatePersonal("phone", v)} />
            <Field label="Şehir" value={cv.personal.city} onChange={(v) => updatePersonal("city", v)} />
            <Field label="LinkedIn" value={cv.personal.linkedin} onChange={(v) => updatePersonal("linkedin", v)} />
            <Field label="Web sitesi" value={cv.personal.website} onChange={(v) => updatePersonal("website", v)} />
            <Field label="Hakkımda" multiline value={cv.personal.summary} onChange={(v) => updatePersonal("summary", v)} />
          </div>
          {mode === "student" && <>
            <div className="form-divider" />
            <SectionHeading eyebrow="ÖĞRENCİ BİLGİLERİ" title="Eğitim durumun" description="Öğrenci CV'si için okul ve bölüm bilgilerini ekle." />
            <div className="form-grid">
              <Field label="Okul adı" value={cv.student.school} onChange={(v) => updateStudent("school", v)} />
              <Field label="Sınıf" value={cv.student.grade} onChange={(v) => updateStudent("grade", v)} />
              <Field label="Alan / Bölüm" value={cv.student.department} onChange={(v) => updateStudent("department", v)} />
              <Field label="Mezuniyet tarihi" value={cv.student.expectedGraduation} onChange={(v) => updateStudent("expectedGraduation", v)} />
              <Field label="Kariyer hedefi" multiline value={cv.student.objective} onChange={(v) => updateStudent("objective", v)} />
            </div>
          </>}
          <div className="form-divider" />
          <SectionHeading eyebrow="PROFİL FOTOĞRAFI" title="Fotoğrafını ekle" description="JPG veya PNG formatında, en fazla 3 MB." />
          <div className="photo-upload">
            {photo ? <img src={photo} alt="CV profil fotoğrafı" /> : <div className="photo-placeholder">＋</div>}
            <div><strong>Profil fotoğrafı</strong><p>Fotoğrafını seçerek CV önizlemesine ekleyebilirsin.</p><input type="file" accept="image/png,image/jpeg" onChange={(e) => handlePhoto(e.target.files?.[0])} /></div>
          </div>
        </>
      );
    }

    if (tab === "skills") {
      return (
        <>
          <SectionHeading eyebrow="ADIM 07" title="Yetenekler ve diller" description="Sahip olduğun becerileri ve bildiğin dilleri ekle." />
          <label className="field">
            <span>Yetenekler</span>
            <textarea value={cv.skills.join(", ")} placeholder="Örn. Takım çalışması, iletişim, problem çözme" onChange={(e) => setCV((old) => ({ ...old, skills: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) }))} />
            <small>Yetenekleri virgülle ayırarak yazabilirsin.</small>
          </label>
          <div className="form-divider" />
          <SectionHeading eyebrow="YABANCI DİLLER" title="Dil bilgisi" action={<button className="small-action" onClick={() => setCV((old) => ({ ...old, languages: [...old.languages, { name: "", level: "Orta" }] }))}>+ Dil ekle</button>} />
          {cv.languages.map((language, index) => (
            <div className="language-row" key={index}>
              <Field label="Dil" value={language.name} onChange={(value) => setCV((old) => ({ ...old, languages: old.languages.map((item, i) => i === index ? { ...item, name: value } : item) }))} />
              <label className="field"><span>Seviye</span><select value={language.level} onChange={(e) => setCV((old) => ({ ...old, languages: old.languages.map((item, i) => i === index ? { ...item, level: e.target.value } : item) }))}><option>Başlangıç</option><option>Orta</option><option>İyi</option><option>İleri</option><option>Anadil</option></select></label>
              <button className="remove" onClick={() => setCV((old) => ({ ...old, languages: old.languages.filter((_, i) => i !== index) }))}>Sil</button>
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
        <SectionHeading eyebrow="CV BİLGİLERİ" title={title} description={description} action={<button className="small-action" onClick={() => addEntry(tab)}>+ Yeni ekle</button>} />
        {cv[tab].length === 0 ? (
          <div className="empty-state"><div>＋</div><strong>Henüz bir kayıt eklemedin.</strong><p>Başlamak için aşağıdaki butonu kullan.</p><button className="primary" onClick={() => addEntry(tab)}>İlk kaydı ekle</button></div>
        ) : cv[tab].map((item, index) => renderEntryFields(tab, index, item))}
        <button className="add-button" onClick={() => addEntry(tab)}>+ Yeni kayıt ekle</button>
      </>
    );
  };

  const renderPreviewSection = (title, children) => {
    if (!children) return null;
    if (Array.isArray(children) && children.length === 0) return null;
    return <section className="cv-section"><h3>{title}</h3>{children}</section>;
  };

  const renderCVPreview = () => {
    const p = cv.personal;
    const contact = [p.email, p.phone, p.city, p.linkedin, p.website].filter(Boolean);

    const skills = cv.skills.length
      ? renderPreviewSection("YETENEKLER", <div className="cv-skills">{cv.skills.map((skill, i) => <span key={i}>{skill}</span>)}</div>)
      : null;

    const languages = cv.languages.length
      ? renderPreviewSection("DİLLER", cv.languages.map((language, i) => <div className="cv-language" key={i}><b>{language.name}</b><span>{language.level}</span></div>))
      : null;

    const sections = (
      <>
        {p.summary && renderPreviewSection("HAKKIMDA", <p>{p.summary}</p>)}
        {mode === "student" && (cv.student.school || cv.student.department || cv.student.grade || cv.student.objective) &&
          renderPreviewSection("ÖĞRENCİ BİLGİLERİ", <>
            {cv.student.school && <p>{cv.student.school}</p>}
            {cv.student.department && <p>{cv.student.department}</p>}
            {cv.student.grade && <p>{cv.student.grade}</p>}
            {cv.student.expectedGraduation && <p>Mezuniyet: {cv.student.expectedGraduation}</p>}
            {cv.student.objective && <p>{cv.student.objective}</p>}
          </>)}
        {cv.education.length > 0 && renderPreviewSection("EĞİTİM", cv.education.map((item, i) => <div className="cv-item" key={i}><b>{item.school}</b><div>{item.degree} {item.department}</div><div className="cv-meta">{item.startDate} {item.endDate && `- ${item.endDate}`}</div><p>{item.description}</p></div>))}
        {cv.experience.length > 0 && renderPreviewSection("DENEYİM", cv.experience.map((item, i) => <div className="cv-item" key={i}><b>{item.position}</b><div>{item.company}</div><div className="cv-meta">{item.startDate} {item.endDate && `- ${item.endDate}`}</div><p>{item.description}</p></div>))}
        {cv.projects.length > 0 && renderPreviewSection("PROJELER", cv.projects.map((item, i) => <div className="cv-item" key={i}><b>{item.name}</b><div className="cv-meta">{item.role} {item.date}</div><p>{item.description}</p></div>))}
        {cv.activities.length > 0 && renderPreviewSection("AKTİVİTELER", cv.activities.map((item, i) => <div className="cv-item" key={i}><b>{item.name}</b><div>{item.organization}</div><div className="cv-meta">{item.date}</div><p>{item.description}</p></div>))}
        {cv.certificates.length > 0 && renderPreviewSection("SERTİFİKALAR", cv.certificates.map((item, i) => <div className="cv-item" key={i}><b>{item.name}</b><div>{item.institution}</div><div className="cv-meta">{item.date}</div></div>))}
      </>
    );

    const photoStyle = {
      width: 90,
      height: 90,
      objectFit: "cover",
      display: "block",
    };

    const sharedPaper = {
      boxSizing: "border-box",
      width: "100%",
      maxWidth: 600,
      minWidth: 0,
      margin: "0 auto",
      background: "#fff",
      color: "#263044",
      overflow: "hidden",
    };

    if (template === "minimal") {
      return (
        <div className="paper cv-single-column cv-template-minimal" data-template="minimal" style={{ ...sharedPaper, display: "block", padding: "34px 38px" }}>
          <header style={{ textAlign: "left", borderBottom: "1px solid #e5e7eb", paddingBottom: 22, marginBottom: 22 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, minWidth: 0 }}>
              {photo && <img src={photo} alt="Profil" style={{ ...photoStyle, width: 68, height: 68, borderRadius: "50%", flexShrink: 0 }} />}
              <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                <h1 style={{ fontSize: 27, fontWeight: 600, margin: 0 }}>{p.fullName || "Ad Soyad"}</h1>
                <div className="cv-headline" style={{ color: "#64748b", marginTop: 5 }}>{p.headline}</div>
              </div>
            </div>
            <div className="cv-contact" style={{ marginTop: 16, color: "#64748b", fontSize: 9, overflowWrap: "anywhere" }}>{contact.join("  •  ")}</div>
          </header>
          <main className="cv-main" style={{ padding: 0, minWidth: 0 }}>{sections}{skills}{languages}</main>
        </div>
      );
    }

    if (template === "classic") {
      return (
        <div className="paper cv-classic-layout" data-template="classic" style={{ ...sharedPaper, display: "block", padding: "36px 40px", color: "#282828", fontFamily: "Georgia, serif" }}>
          <header style={{ textAlign: "center", borderBottom: "2px solid #343434", paddingBottom: 19, marginBottom: 24 }}>
            <h1 style={{ fontSize: 28, letterSpacing: 1.5, margin: "0 0 8px", textTransform: "uppercase" }}>{p.fullName || "Ad Soyad"}</h1>
            <div style={{ fontSize: 12, fontStyle: "italic", marginBottom: 12 }}>{p.headline}</div>
            <div style={{ fontSize: 9, lineHeight: 1.8, overflowWrap: "anywhere" }}>{contact.join("  |  ")}</div>
          </header>
          <main className="cv-main" style={{ padding: 0, minWidth: 0 }}>{sections}{skills}{languages}</main>
        </div>
      );
    }

    if (template === "creative") {
      return (
        <div className="paper cv-creative-layout" data-template="creative" style={{ ...sharedPaper, display: "block" }}>
          <header style={{ background: "linear-gradient(125deg,#4935a8,#8b5cf6 65%,#ec4899)", color: "#fff", padding: "28px 26px", display: "flex", gap: 18, alignItems: "center", minWidth: 0 }}>
            <div style={{ width: 76, height: 76, flex: "0 0 76px", borderRadius: 18, overflow: "hidden", background: "rgba(255,255,255,.2)", display: "grid", placeItems: "center" }}>
              {photo ? <img src={photo} alt="Profil" style={{ ...photoStyle, width: "100%", height: "100%" }} /> : <span style={{ fontSize: 25 }}>✦</span>}
            </div>
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <h1 style={{ margin: 0, fontSize: 25 }}>{p.fullName || "Ad Soyad"}</h1>
              <div style={{ marginTop: 5, opacity: .9 }}>{p.headline}</div>
              <div style={{ fontSize: 9, marginTop: 10, lineHeight: 1.7 }}>{[p.email, p.phone, p.city].filter(Boolean).join("  •  ")}</div>
            </div>
          </header>
          <div style={{ display: "flex", flexDirection: "row", alignItems: "stretch", minWidth: 0 }}>
            <main className="cv-main" style={{ boxSizing: "border-box", width: "66%", flex: "1 1 66%", minWidth: 0, padding: "22px 24px" }}>
              {sections}
            </main>
            <aside style={{ boxSizing: "border-box", width: "34%", flex: "0 0 34%", minWidth: 0, background: "#f4efff", padding: "22px 14px", borderLeft: "4px solid #8b5cf6", overflowWrap: "anywhere" }}>
              {skills}
              {languages}
              {contact.slice(3).map((x, i) => <p key={i} style={{ fontSize: 9, overflowWrap: "anywhere" }}>{x}</p>)}
            </aside>
          </div>
        </div>
      );
    }

    const corporate = template === "corporate";

    return (
      <div
        className={`paper cv-two-column ${corporate ? "cv-template-corporate" : "cv-template-modern"}`}
        data-template={template}
        style={{
          ...sharedPaper,
          display: "flex",
          flexDirection: "row",
          alignItems: "stretch",
        }}
      >
        <aside
          className="cv-sidebar"
          style={{
            boxSizing: "border-box",
            background: corporate ? "#eaf0f5" : "#17243b",
            color: corporate ? "#26364a" : "#fff",
            padding: "25px 17px",
            width: corporate ? "34%" : "36%",
            flex: corporate ? "0 0 34%" : "0 0 36%",
            minWidth: 0,
            overflowWrap: "anywhere",
          }}
        >
          <div className="cv-profile-photo" style={{
            width: 92,
            height: 92,
            maxWidth: "100%",
            borderRadius: corporate ? 12 : "50%",
            overflow: "hidden",
            margin: "0 auto 17px",
            background: corporate ? "#d5dee8" : "#293c59",
            display: "grid",
            placeItems: "center",
          }}>
            {photo
              ? <img src={photo} alt="Profil" style={{ ...photoStyle, width: "100%", height: "100%" }} />
              : <span style={{ fontSize: 10 }}>Fotoğraf</span>}
          </div>

          <h1 style={{ fontSize: corporate ? 20 : 23, lineHeight: 1.2, overflowWrap: "anywhere", color: "inherit" }}>
            {p.fullName || "Ad Soyad"}
          </h1>
          <div className="cv-headline" style={{ color: corporate ? "#52677e" : "#c5d2e5", overflowWrap: "anywhere" }}>
            {p.headline}
          </div>

          <div className="cv-sidebar-contact" style={{ marginTop: 20 }}>
            {contact.map((value, i) => (
              <p key={i} style={{ color: "inherit", overflowWrap: "anywhere", fontSize: 9 }}>{value}</p>
            ))}
          </div>

          {skills && <div style={{ marginTop: 20 }}>{skills}</div>}
          {languages && <div style={{ marginTop: 18 }}>{languages}</div>}
        </aside>

        <main
          className="cv-main"
          style={{
            boxSizing: "border-box",
            width: corporate ? "66%" : "64%",
            flex: "1 1 0%",
            minWidth: 0,
            padding: "25px 22px",
            overflowWrap: "anywhere",
          }}
        >
          {sections}
        </main>
      </div>
    );
  };

  const renderBuilder = () => (
    <div className="page-content builder-page">
      <div className="page-heading">
        <div><span className="eyebrow">CV ÇALIŞMA ALANI</span><h1>CV düzenleyici</h1><p>Bilgilerini düzenle, tasarımını seç ve CV'ni önizle.</p></div>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
  <button className="primary" onClick={downloadPDF} disabled={busy}>
    {busy ? "Hazırlanıyor..." : "↓ PDF olarak indir"}
  </button>

  <button className="primary" onClick={downloadDOCX} disabled={busy}>
    {busy ? "Hazırlanıyor..." : "↓ Word olarak indir"}
  </button>
</div>
      </div>
      <div className="builder-mode">
        <span>CV türü</span>
        <button className={mode === "student" ? "mode-option selected" : "mode-option"} onClick={() => setMode("student")}>Öğrenci CV'si</button>
        <button className={mode === "general" ? "mode-option selected" : "mode-option"} onClick={() => setMode("general")}>Genel CV</button>
      </div>
      <div className="builder-layout">
        <section className="editor-panel">
          <div className="editor-panel-heading"><div><span className="eyebrow">DÜZENLEME</span><h2>CV bilgilerin</h2></div><span className="step-count">{tabs.findIndex((x) => x.id === tab) + 1} / 7</span></div>
          <nav className="editor-tabs">
            {tabs.map((item) => <button key={item.id} className={tab === item.id ? "editor-tab active" : "editor-tab"} onClick={() => setTab(item.id)}><span>{item.icon}</span>{item.label}</button>)}
          </nav>
          <div className="editor-form">{renderBuilderForm()}</div>
          <div className="editor-footer"><span><i className="check">✓</i> Bilgilerin düzenlenebilir.</span><button className="next" onClick={() => setTab(tabs[(tabs.findIndex((x) => x.id === tab) + 1) % tabs.length].id)}>Sonraki bölüm →</button></div>
        </section>
        <section className="preview-area">
          <div className="preview-toolbar"><div><span className="eyebrow">CANLI GÖRÜNÜM</span><h2>CV önizlemesi</h2></div><span className="ats-pill">ATS {atsScore}/100</span></div>
          <div className="template-picker">
            <div className="template-picker-heading"><strong>CV tasarımı</strong><button onClick={() => changeView("templates")}>Tümünü gör →</button></div>
            <div className="template-options">
              {templates.map((item) => <button key={item.id} className={template === item.id ? "template-option selected" : "template-option"} onClick={() => setTemplate(item.id)}><span className={`template-symbol symbol-${item.id}`}>{item.id === "creative" ? "✦" : item.id === "classic" ? "▤" : item.id === "minimal" ? "—" : "▥"}</span><b>{item.name}</b></button>)}
            </div>
          </div>
          <div className="paper-wrap">{renderCVPreview()}</div>
          <div className="preview-note"><span>ⓘ</span><p>Bu alan CV'nin canlı önizlemesidir. Yaptığın değişiklikler burada görünür.</p></div>
        </section>
      </div>
    </div>
  );

  const renderGalleryMockup = (id) => {
    if (id === "modern") return <div className="mock-modern"><div className="mock-modern-side"><i /><b /><b /><b /><b /></div><div className="mock-modern-main"><strong /><i /><i /><i /><strong /><i /><i /></div></div>;
    if (id === "minimal") return <div className="mock-minimal"><strong /><i /><i /><hr /><b /><i /><i /><b /><i /><i /></div>;
    if (id === "classic") return <div className="mock-classic"><strong /><i /><hr /><b /><i /><i /><b /><i /><i /><b /><i /></div>;
    if (id === "creative") return <div className="mock-creative"><div /><strong /><i /><i /><b /><i /><i /><b /><i /></div>;
    return <div className="mock-corporate"><div className="mock-corporate-side"><i /><b /><i /><i /><b /><i /></div><div className="mock-corporate-main"><strong /><i /><i /><b /><i /><i /><b /><i /></div></div>;
  };

  const renderTemplates = () => (
    <div className="page-content">
      <div className="page-heading"><div><span className="eyebrow">TASARIM GALERİSİ</span><h1>CV şablonları</h1><p>İhtiyacına uygun tasarımı seç ve CV'nde kullan.</p></div></div>
      <div className="template-gallery">
        {templates.map((item) => (
          <button className={template === item.id ? "gallery-card selected" : "gallery-card"} key={item.id} onClick={() => { setTemplate(item.id); setView("builder"); }}>
            <div className={`gallery-preview gallery-${item.id}`}>
              <div className="gallery-sheet">{renderGalleryMockup(item.id)}</div>
            </div>
            <div className="gallery-card-info"><div><strong>{item.name}</strong><p>{item.description}</p></div><span>{template === item.id ? "✓ Seçili" : "Seç →"}</span></div>
          </button>
        ))}
      </div>
    </div>
  );

  const renderAssistant = () => (
    <div className="page-content">
      <div className="page-heading"><div><span className="eyebrow">AKILLI YARDIMCI</span><h1>CV asistanı</h1><p>CV hazırlarken sorularını sorabilir ve metinlerin hakkında yardım alabilirsin.</p></div></div>
      <div className="assistant-layout">
        <div className="assistant-intro">
          <div className="assistant-big-icon">✧</div><h2>CV'ni birlikte geliştirelim.</h2>
          <p>Kendini tanıtma metni, yetenekler, eğitim bilgileri ve CV düzeni hakkında sorularını yazabilirsin.</p>
          <div className="suggestion-list">
            <button onClick={() => setChatInput("Hakkımda bölümünü nasıl yazmalıyım?")}>Hakkımda bölümünü nasıl yazmalıyım?</button>
            <button onClick={() => setChatInput("Öğrenci CV'sinde hangi bilgiler olmalı?")}>Öğrenci CV'sinde neler olmalı?</button>
            <button onClick={() => setChatInput("CV'mi nasıl daha profesyonel yapabilirim?")}>CV'mi nasıl geliştirebilirim?</button>
          </div>
        </div>
        <div className="assistant-chat">
          <div className="assistant-chat-heading"><div className="assistant-avatar">✧</div><div><strong>CV Studio Asistanı</strong><span>Yardım için hazır</span></div></div>
          <div className="ai-chat-messages">
            {chatMessages.map((message, index) => <div className={message.role === "user" ? "ai-message user-message" : "ai-message assistant-message"} key={index}><span className="message-author">{message.role === "user" ? "Sen" : "Asistan"}</span><p>{message.content}</p></div>)}
            {chatBusy && <div className="typing">Yanıt hazırlanıyor...</div>}
          </div>
          <form className="ai-chat-form" onSubmit={sendChat}>
            <textarea value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Mesajını buraya yaz..." rows="2" />
            <button className="ai-send" disabled={chatBusy}>Gönder →</button>
          </form>
        </div>
      </div>
    </div>
  );

  const renderFeedback = () => (
    <div className="page-content">
      <div className="page-heading"><div><span className="eyebrow">KULLANICI DESTEĞİ</span><h1>Geri bildirim</h1><p>Karşılaştığın hataları veya geliştirme önerilerini bize ilet.</p></div></div>
      <div className="feedback-layout">
        <div className="feedback-info"><div className="feedback-illustration">✉</div><h2>Fikrini bizimle paylaş.</h2><p>Bildirimlerin CV Studio'yu geliştirmemize yardımcı olur. Yaşadığın sorunları mümkün olduğunca açıklayıcı yazabilirsin.</p><div className="feedback-points"><span>✓ Hata bildirimleri</span><span>✓ Tasarım önerileri</span><span>✓ Yeni özellik istekleri</span></div></div>
        <form className="feedback-form" onSubmit={sendFeedback}>
          <SectionHeading eyebrow="BİLDİRİM FORMU" title="Mesajını gönder" description="Formu doldurup gönder butonuna bas." />
          <label className="field"><span>Bildirim türü</span><select value={feedbackCategory} onChange={(e) => setFeedbackCategory(e.target.value)}><option>Hata bildirimi</option><option>Öneri</option><option>Yeni özellik isteği</option><option>Diğer</option></select></label>
          <Field label="Mesajın" multiline value={feedbackMessage} placeholder="Karşılaştığın durumu veya önerini anlat..." onChange={setFeedbackMessage} />
          <Field label="İletişim bilgisi (isteğe bağlı)" value={feedbackContact} placeholder="E-posta adresin" onChange={setFeedbackContact} />
          <button className="primary" disabled={busy}>{busy ? "Gönderiliyor..." : "Geri bildirimi gönder →"}</button>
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
        <footer className="site-footer"><span>CV Studio</span><span>Profesyonel CV hazırlama platformu</span><span className="founder">Kurucu: Yağız</span></footer>
      </main>
    </div>
  );
}

function AppRouter() {
  const [adminMode, setAdminMode] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [accessCode, setAccessCode] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  useEffect(() => {
    fetch("/api/access/status")
      .then((response) => response.json())
      .then((data) => {
        if (data.authorized || data.loggedIn || data.valid) setAuthorized(true);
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

  if (checking) return <div className="login-screen"><div className="login-card"><div className="brand-mark">C</div><h2>CV Studio</h2><p>Çalışma alanın hazırlanıyor...</p></div></div>;

  if (!authorized) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={login}>
          <div className="brand-mark">C</div><span className="eyebrow">CV STUDIO WORKSPACE</span><h1>Hoş geldin.</h1><p>Devam etmek için erişim kodunu gir.</p>
          <label className="field"><span>Erişim kodu</span><input value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="Erişim kodunu yaz" autoComplete="off" /></label>
          {loginError && <p className="login-error">{loginError}</p>}
          <button className="primary" disabled={loginBusy}>{loginBusy ? "Kontrol ediliyor..." : "Giriş yap →"}</button>
        </form>
      </div>
    );
  }

  if (adminMode) {
  return <AdminPanel onExit={() => setAdminMode(false)} />;
}

return (
  <>
    <CVBuilder />
    <button
      onClick={() => setAdminMode(true)}
      style={{ position: "fixed", bottom: 12, right: 12, zIndex: 9999 }}
    >
      Yönetici
    </button>
  </>
);
}

createRoot(document.getElementById("root")).render(<AppRouter />);
