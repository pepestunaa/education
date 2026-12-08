export default function Brand({ className }: { className: string }) {
  return <a href="/" className={`${className} mcc-brand-lockup`} aria-label="MCC Education, beranda">
    <span className="mcc-logo" aria-hidden="true"><img src="/logo-mcc.png" alt="" width={1048} height={620}/></span>
    <span className="mcc-brand-name"><strong>MCC</strong> Education</span>
  </a>;
}
