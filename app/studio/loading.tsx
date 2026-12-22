export default function StudioLoading() {
  return (
    <div className="studio studio-loading-shell" role="status" aria-live="polite" aria-label="Loading Studio">
      <aside className="studio-side studio-loading-side">
        <strong className="studio-loading-brand">W<span>.</span> Studio</strong>
        <div className="studio-loading-block bright" />
        <div className="studio-loading-block" />
        <div className="studio-loading-block" />
        <div className="studio-loading-block" />
        <div className="studio-loading-block" />
      </aside>
      <main className="studio-main studio-loading-main">
        <div className="studio-top"><span className="studio-loading-line short"/><span className="studio-loading-line action"/></div>
        <div className="studio-loading-content"><span className="studio-loading-line title"/><span className="studio-loading-line medium"/><div className="studio-loading-card"/><div className="studio-loading-card second"/></div>
      </main>
    </div>
  );
}
