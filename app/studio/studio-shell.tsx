"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { Plus, Menu, Search, X, Sparkles } from "lucide-react";

type NavItem = { label: string; href: string; icon: ReactNode };
type StudioFeedback = { demoMode: boolean; setDemoMode: (value: boolean) => void; notify: (message: string) => void };
const StudioFeedbackContext = createContext<StudioFeedback | null>(null);
export function useStudioFeedback() {
  const value = useContext(StudioFeedbackContext);
  if (!value) throw Error("Studio feedback context is unavailable");
  return value;
}

export function StudioShell({
  currentTab,
  headerLabel,
  items,
  brand,
  themeToggle,
  notice,
  userName,
  userEmail,
  userRole,
  demoMode,
  children,
}: {
  currentTab: string;
  headerLabel: string;
  items: NavItem[];
  brand: ReactNode;
  themeToggle: ReactNode;
  notice: ReactNode;
  userName: string;
  userEmail: string;
  userRole: string;
  demoMode: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pendingTab, setPendingTab] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [demoOverride, setDemoOverride] = useState<{ base: boolean; value: boolean } | null>(null);
  const [toast, setToast] = useState("");

  const visibleDemoMode = demoOverride?.base === demoMode ? demoOverride.value : demoMode;
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const feedback: StudioFeedback = {
    demoMode: visibleDemoMode,
    setDemoMode: (value) => setDemoOverride({ base: demoMode, value }),
    notify: setToast,
  };

  const selectedTab = isPending ? pendingTab || currentTab : currentTab;

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") { setMobileOpen(false); setSearchOpen(false); }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, []);

  function navigate(event: MouseEvent<HTMLAnchorElement>, tab: string, href: string) {
    if (
      event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || tab === selectedTab
    ) return;
    event.preventDefault();
    setPendingTab(tab);
    setMobileOpen(false);
    startTransition(() => router.push(href, { scroll: false }));
  }

  return (
    <StudioFeedbackContext.Provider value={feedback}>
    <div className={`studio ${collapsed ? "studio-collapsed" : ""}`}>
      {mobileOpen && <button className="studio-mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`studio-side ${mobileOpen ? "mobile-open" : ""} ${collapsed ? "collapsed" : ""}`}>
        {brand}
        <p className="studio-subtitle">Editorial workspace</p>
        <div className="studio-nav-label">WORKSPACE</div>
        <Link href="/studio?tab=Create+with+AI" className="studio-create-ai" onClick={(event) => navigate(event, "Content", "/studio?tab=Create+with+AI")}><Sparkles size={18}/> Create with AI</Link>
        {items.map((item) => (
          <Link
            className={`navitem ${item.label === selectedTab ? "active" : ""}`}
            key={item.label}
            href={item.href}
            aria-current={item.label === selectedTab ? "page" : undefined}
            onClick={(event) => navigate(event, item.label, item.href)}
          >
            {item.icon}
            {item.label}
          </Link>
        ))}
        <div className="studio-side-bottom">
          <div className={`studio-mode-indicator ${visibleDemoMode ? "demo" : "live"}`}><span className="studio-mode-dot" />{visibleDemoMode ? "Demo mode active" : "Live access mode"}</div>
          <div className="studio-user"><span className="studio-user-avatar">{userName.trim().charAt(0).toUpperCase() || "U"}</span><span><strong>{userName}</strong><small>{userRole}{userEmail ? ` · ${userEmail}` : ""}</small></span></div>
        </div>
      </aside>
      <main className="studio-main">
        <div className="studio-top">
          <div className="studio-top-left">
            <button type="button" className="studio-mobile-menu" aria-label={collapsed ? "Expand navigation" : "Collapse navigation"} onClick={() => {
              if (window.matchMedia("(max-width: 950px)").matches) setMobileOpen(!mobileOpen);
              else setCollapsed(!collapsed);
            }}>{mobileOpen ? <X size={19}/> : <Menu size={19}/>}</button>
            <div className="studio-crumb">W Studio / <strong>{headerLabel}</strong></div>
          </div>
          <div className="row studio-header-actions">
            <button type="button" className="studio-search" onClick={() => setSearchOpen(true)}><Search size={19}/><span>Search anything</span><kbd>⌘ K</kbd></button>
            <span className="studio-theme-toggle">{themeToggle}</span>
            <Link
              href="/studio?tab=Editor&id="
              className="btn studio-new-story"
              onClick={(event) => navigate(event, "Editor", "/studio?tab=Editor&id=")}
            >
              <Plus size={17} /> New story
            </Link>
          </div>
        </div>
        {searchOpen && <StudioSearch items={items} value={searchQuery} onChange={setSearchQuery} onClose={() => { setSearchOpen(false); setSearchQuery(""); }} onNavigate={href => { setSearchOpen(false); setSearchQuery(""); router.push(href); }} />}
        <div className="stack" aria-busy={isPending}>
          {notice}
          {isPending && <div className="studio-nav-pending" role="status" aria-live="polite"><span className="studio-spinner" aria-hidden="true"/><span>Loading {selectedTab.toLowerCase()}…</span></div>}
          {children}
        </div>
      </main>
      {toast && <div className="studio-toast" role="status" aria-live="polite">{toast}</div>}
    </div>
    </StudioFeedbackContext.Provider>
  );
}

function StudioSearch({ items, value, onChange, onClose, onNavigate }: { items: NavItem[]; value: string; onChange: (value: string) => void; onClose: () => void; onNavigate: (href: string) => void }) {
  const results = useMemo(() => items.filter(item => item.label.toLowerCase().includes(value.trim().toLowerCase())), [items, value]);
  return <div className="studio-search-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="studio-search-dialog" role="dialog" aria-modal="true" aria-label="Search Studio">
      <div className="studio-search-input"><Search size={19}/><input autoFocus aria-label="Search Studio" placeholder="Search anything" value={value} onChange={event => onChange(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && results[0]) onNavigate(results[0].href); }}/><kbd>ESC</kbd><button type="button" aria-label="Close search" onClick={onClose}><X size={18}/></button></div>
      <div className="studio-search-results">{results.length ? results.map(item => <button type="button" key={item.label} onClick={() => onNavigate(item.href)}>{item.icon}<span>{item.label}</span><span className="muted">Open section</span></button>) : <p>No Studio sections match “{value}”.</p>}</div>
    </section>
  </div>;
}

