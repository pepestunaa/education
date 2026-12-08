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
      <a className="mcc-login-back" href="/#mcc-courses">Kembali ke pilihan kelas</a>
      <section className="mcc-login-card" aria-labelledby="login-title">
        <header className="mcc-login-card-heading">
          <h1 id="login-title">Masuk dengan akun kampus UMK</h1>
        </header>
        <div className="mcc-login-panel">
          <LoginForm onSignedIn={goToDestination} />
        </div>
      </section>
    </main>
  </div>;
}
