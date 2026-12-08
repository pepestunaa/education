"use client";

import { useEffect, useState, type FormEvent } from "react";

export default function LoginForm({ onSignedIn, onCancel }: {
  onSignedIn: () => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { setReady(true); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);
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
    <div className="mcc-fields">
      <label>NIM
        <input name="nim" autoComplete="username" inputMode="numeric" pattern="[0-9]+" required maxLength={24} />
      </label>
      <label>Kata sandi
        <input name="password" type="password" autoComplete="current-password" required maxLength={256} />
      </label>
    </div>
    {error && <p className="mcc-error" role="alert">{error}</p>}
    <div className="mcc-login-actions">
      <button type="submit" className="mcc-button" disabled={!ready || busy}>{busy ? "Memproses…" : "Masuk"}</button>
      {onCancel && <button type="button" className="mcc-secondary" onClick={onCancel} disabled={busy}>Batal</button>}
    </div>
  </form>;
}
