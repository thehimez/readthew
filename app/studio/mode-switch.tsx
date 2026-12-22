"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { changeMode } from "./actions";
import { useStudioFeedback } from "./studio-shell";

export function ModeSwitch({ enabled, compact = false, banner = false }: { enabled: boolean; compact?: boolean; banner?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const { demoMode, setDemoMode, notify } = useStudioFeedback();
  const active = demoMode ?? enabled;
  const next = !active;

  function confirm() {
    setError("");
    startTransition(async () => {
      try {
        const result = await changeMode(next);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setDemoMode(result.demo);
        setOpen(false);
        notify(result.demo ? "Demo mode is on. Saved and verified." : "Demo mode is off. Saved and verified.");
      } catch {
        setError("Could not save the launch mode. Check your connection and try again.");
      }
    });
  }

  return (
    <>
      <div className={banner ? `settings-demo-banner ${active ? "is-demo" : "is-live"}` : `mode-switch-row ${compact ? "mode-switch-compact" : ""}`}>
        {!compact && <div>{banner ? <h3>{active ? "Demo mode is active" : "Demo mode is off"}</h3> : <strong>{active ? "Demo mode is on" : "Demo mode is off"}</strong>}<p>{active ? "Anyone can read published content. Payments are disabled." : "Commercial access rules are active. Real users can access the site according to membership and access settings."}</p></div>}
        <button type="button" role="switch" aria-checked={active} aria-label="Demo mode" className={`mode-switch ${active ? "is-on" : ""}`} disabled={pending} onClick={() => setOpen(true)}><span /></button>
      </div>
      {open && <div className="modal-wrap mode-dialog-wrap" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setOpen(false); }}>
        <section className="modal mode-dialog" role="alertdialog" aria-modal="true" aria-labelledby="mode-dialog-title" aria-describedby="mode-dialog-description">
          <button type="button" className="mode-dialog-close" aria-label="Close dialog" disabled={pending} onClick={() => setOpen(false)}><X size={20} /></button>
          <span className="eyebrow">CONFIRM MODE CHANGE</span>
          <h2 id="mode-dialog-title">{next ? "Turn demo mode on?" : "Turn demo mode off?"}</h2>
          <p id="mode-dialog-description">{next ? "The site will use demo behavior: open reading, login and credit rules overridden, and payments disabled." : "The site will leave demo behavior. Commercial access rules will apply, and real users may access the site according to your membership and payment configuration."}</p>
          {!next && <p className="mode-warning">Check that membership, payment, and access settings are ready before inviting real users.</p>}
          {error && <p className="mode-warning" role="alert">{error}</p>}
          <div className="mode-dialog-actions"><button type="button" className="btn" disabled={pending} onClick={() => setOpen(false)}>Cancel</button><button type="button" className="btn accent" disabled={pending} onClick={confirm}>{pending ? "Saving…" : `Turn ${next ? "on" : "off"} demo mode`}</button></div>
        </section>
      </div>}
    </>
  );
}
