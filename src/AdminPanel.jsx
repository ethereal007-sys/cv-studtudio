
import React, { useState } from "react";

export default function AdminPanel({ onExit }) {
  const [password, setPassword] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [codes, setCodes] = useState([]);
  const [generated, setGenerated] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function request(url, method = "GET") {
    const response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": password,
      },
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "İşlem başarısız.");
    return data;
  }

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const data = await request("/api/admin/codes");
      setCodes(data.codes || []);
      setAuthenticated(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    try {
      const data = await request("/api/admin/codes");
      setCodes(data.codes || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function generate() {
    if (!window.confirm("50 yeni erişim kodu oluşturulsun mu?")) return;

    setBusy(true);
    setError("");

    try {
      const data = await request("/api/admin/codes/generate", "POST");
      setGenerated(data.codes || []);
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function codeAction(id, action) {
    const message = action === "revoke"
      ? "Bu erişim kodu iptal edilsin mi?"
      : "Bu kodun tarayıcı bağlantısı sıfırlansın mı?";

    if (!window.confirm(message)) return;

    setBusy(true);
    setError("");

    try {
      await request(`/api/admin/codes/${id}/${action}`, "POST");
      await refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!authenticated) {
    return (
      <div className="login-screen">
        <form className="login-card" onSubmit={login}>
          <div className="brand-mark">C</div>
          <span className="eyebrow">CV STUDIO ADMIN</span>
          <h1>Yönetici girişi</h1>

          <label className="field">
            <span>Yönetici şifresi</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {error && <p className="login-error">{error}</p>}

          <button className="primary" disabled={busy}>
            {busy ? "Kontrol ediliyor..." : "Yönetici olarak gir"}
          </button>

          <button type="button" onClick={onExit}>Geri dön</button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <main className="main-workspace" style={{ padding: 30, width: "100%" }}>
        <h1>CV Studio Yönetici Paneli</h1>
        <p>Toplam kayıtlı kod: {codes.length}</p>

        <button className="primary" onClick={generate} disabled={busy}>
          50 yeni kod oluştur
        </button>

        <button onClick={refresh} disabled={busy}>
          Listeyi yenile
        </button>

        <button onClick={() => {
          setPassword("");
          setAuthenticated(false);
          setGenerated([]);
        }}>
          Yönetici oturumunu kapat
        </button>

        <button onClick={onExit}>CV ekranına dön</button>

        {error && <p className="login-error">{error}</p>}

        {generated.length > 0 && (
          <section>
            <h2>Yeni oluşturulan kodlar</h2>
            <p>Bu kodları güvenli bir yere kaydet. Daha sonra tekrar gösterilemez.</p>
            <textarea
              readOnly
              rows={12}
              value={generated.join("\n")}
              style={{ width: "100%", maxWidth: 500 }}
            />
          </section>
        )}

        <h2>Erişim kodları</h2>

        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Erişim Kodu</th>
                <th>Durum</th>
                <th>Oluşturulma</th>
                <th>Aktivasyon</th>
                <th>Cihaz</th>
                <th>İşlemler</th>
              </tr>
            </thead>

            <tbody>
              {codes.map((code) => (
                <tr key={code.id}>
                  <td>
                    <strong>
                      {code.code || "Eski kod (gösterilemiyor)"}
                    </strong>
                  </td>

                  <td>{code.is_active ? "Aktif" : "Pasif"}</td>

                  <td>
                    {code.created_at
                      ? new Date(code.created_at).toLocaleDateString("tr-TR")
                      : "-"}
                  </td>

                  <td>
                    {code.activated_at
                      ? new Date(code.activated_at).toLocaleDateString("tr-TR")
                      : "-"}
                  </td>

                  <td>{code.is_bound ? "Bağlı" : "Bağlı değil"}</td>

                  <td>
                    <button
                      disabled={busy || !code.is_active}
                      onClick={() => codeAction(code.id, "revoke")}
                    >
                      İptal et
                    </button>

                    <button
                      disabled={busy || !code.is_bound}
                      onClick={() => codeAction(code.id, "reset")}
                    >
                      Bağlantıyı sıfırla
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
