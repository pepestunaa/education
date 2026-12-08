"use client";

import { useEffect, useId, useState, type FormEvent } from "react";

export default function LoginForm({ onSignedIn, onCancel }: {
  onSignedIn: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const nimId = useId();
  const passwordId = useId();

  useEffect(() => { setReady(true); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    setShowPassword(false);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/anggota", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: data.get("nim"), password: data.get("password") }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        setError(result?.error || "Belum bisa masuk. Coba lagi sebentar.");
        return;
      }

      form.reset();
      try {
        await onSignedIn();
      } catch {
        setError("Sudah masuk, tetapi halaman belum bisa dimuat. Muat ulang halaman untuk melanjutkan.");
      }
    } catch {
      setError("Belum bisa masuk. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="mcc-login-form" method="post" onSubmit={submit}>
    <div className="mcc-login-fields">
      <div className="mcc-login-field">
        <label htmlFor={nimId}>NIM</label>
        <input id={nimId} name="nim" autoComplete="username" inputMode="numeric" pattern="[0-9]+" required maxLength={24}
          autoCapitalize="none" spellCheck={false} />
      </div>
      <div className="mcc-login-field">
        <label htmlFor={passwordId}>Kata sandi</label>
        <div className="mcc-password-field">
          <input id={passwordId} name="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
            autoCapitalize="none" spellCheck={false} required maxLength={256} />
          <button type="button" className="mcc-password-toggle" aria-controls={passwordId}
            aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            disabled={!ready || busy} onClick={() => setShowPassword(shown => !shown)}>
            {showPassword ? "Sembunyikan" : "Tampilkan"}
          </button>
        </div>
      </div>
    </div>
    {error && <p className="mcc-error" role="alert">{error}</p>}
    <div className="mcc-login-actions">
      <button type="submit" className="mcc-button" disabled={!ready || busy}>{busy ? "Memproses…" : "Masuk"}</button>
      {onCancel && <button type="button" className="mcc-secondary" onClick={onCancel} disabled={busy}>Batal</button>}
    </div>
  </form>;
}
