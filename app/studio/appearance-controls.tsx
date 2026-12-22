"use client";

import { Moon, Sun } from "lucide-react";

function setTheme(theme:"light"|"dark") {
  document.cookie = `theme=${theme}; Path=/; SameSite=Lax; Max-Age=31536000`;
  document.body.classList.toggle("dark", theme === "dark");
}

export function AppearanceControls() {
  return <div className="row appearance-controls"><button className="btn" type="button" onClick={()=>setTheme("light")}><Sun size={17}/> Light</button><button className="btn" type="button" onClick={()=>setTheme("dark")}><Moon size={17}/> Dark</button></div>;
}
