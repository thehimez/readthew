"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

export function FormFeedback({ children, editor = false }: { children: React.ReactNode; editor?: boolean }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (pending) wasPending.current = true;
    else if (wasPending.current) {
      wasPending.current = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [pending]);
  return <>
    <div className={pending && editor ? "editor-saving-content" : undefined}>{children}</div>
    {pending && editor && <div className="editor-saving-overlay" role="status" aria-live="polite"><span className="editor-saving-spinner"/>Saving changes…</div>}
  </>;
}

export function SaveButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button className="btn accent" disabled={pending}>{pending ? "Saving…" : children}</button>;
}
