"use client";

import Blocks from "../Blocks";
import Brand from "../Brand";
import LoginForm from "../LoginForm";

export default function LoginPage() {
  function goToDestination() {
    const destination = new URLSearchParams(window.location.search).get("tujuan");
    window.location.replace(destination === "pengurus" ? "/pengurus" : "/");
  }

  return <div className="mcc-site mcc-login-page">
    <main className="mcc-login-main">
      <div className="mcc-login-art" aria-hidden="true"><Blocks /></div>
      <section className="mcc-login-panel" aria-labelledby="login-title">
        <Brand className="mcc-brand mcc-login-brand" />
        <header className="mcc-login-heading">
          <h1 id="login-title">Masuk anggota</h1>
          <p>Gunakan akun Universitas Muria Kudus.</p>
        </header>
        <LoginForm onSignedIn={goToDestination} />
        <a className="mcc-login-back" href="/#mcc-courses">Kembali ke pilihan kelas</a>
      </section>
    </main>
  </div>;
}
