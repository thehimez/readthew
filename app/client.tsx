"use client";
import { useEffect, useState } from "react";
import { Moon, Sun, Share2, Menu, Search } from "lucide-react";
import { useRouter } from "next/navigation";
export function Tools() {
  const [open, set] = useState(false),
    router = useRouter();
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        router.push("/search");
      }
      if (e.key === "Escape") set(false);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [router]);
  return (
    <>
      <a aria-label="Search" href="/search" className="iconbtn">
        <Search />
      </a>
      <button
        className="iconbtn"
        aria-label="Toggle theme"
        onClick={() => {
          document.cookie =
            "theme=" +
            (document.body.classList.toggle("dark") ? "dark" : "light") +
            "; Path=/; SameSite=Lax; Max-Age=31536000";
        }}
      >
        <Moon className="night" />
        <Sun className="day" />
      </button>
      <button
        aria-expanded={open}
        className="iconbtn mobile-menu"
        aria-label="Menu"
        onClick={() => set(!open)}
      >
        <Menu />
      </button>
      {open && (
        <div className="popover">
          {[
            "Discover",
            "Comparisons",
            "Gaps",
            "Breakdowns",
            "Saved",
            "Membership",
            "About",
          ].map((x) => (
            <a key={x} href={"/" + x.toLowerCase()}>
              {x}
            </a>
          ))}
        </div>
      )}
    </>
  );
}
export function ThemeToggle() {
  return <button className="iconbtn" aria-label="Toggle theme" onClick={() => { document.cookie = "theme=" + (document.body.classList.toggle("dark") ? "dark" : "light") + "; Path=/; SameSite=Lax; Max-Age=31536000"; }}><Moon className="night" /><Sun className="day" /></button>;
}
export function Copy({ value }: { value?: string }) {
  const [message, set] = useState("");
  return (
    <button
      type="button"
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value || location.href);
          set("Copied");
        } catch {
          set("Clipboard unavailable");
        }
      }}
    >
      <Share2 size={16} />
      {message || (value ? "Copy prompt" : "Share")}
    </button>
  );
}
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 8000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
export function Track({
  event,
  subject,
  category,
}: {
  event: string;
  subject: string;
  category?: string;
}) {
  useEffect(() => {
    fetch("/event", {
      method: "POST",
      body: JSON.stringify({ event, subject, category }),
    });
  }, [event, subject, category]);
  return null;
}
