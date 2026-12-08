"use client";

import Brand from "../Brand";
import LoginForm from "../LoginForm";

export default function LoginPage() {
  function goToDestination() {
    const destination = new URLSearchParams(window.location.search).get("tujuan");
    window.location.replace(destination === "pengurus" ? "/pengurus" : "/");
  }

  return <div className="mcc-site">
    <header className="mcc-header">
      <div className="mcc-wrap mcc-nav">
        <Brand className="mcc-brand" />
      </div>
    </header>
    <main className="mcc-wrap mcc-login-main">
      <a className="mcc-login-back" href="/">Kembali ke pilihan kelas</a>
      <section className="mcc-login-panel" aria-labelledby="login-title">
        <h1 id="login-title">Masuk dengan akun kampus UMK</h1>
        <LoginForm onSignedIn={goToDestination} />
      </section>
    </main>
  </div>;
}
