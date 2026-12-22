"use client";

import { useState, useTransition } from "react";
import { act } from "./actions";

export function OptimisticAction({
  op,
  id,
  next,
  remove,
}: {
  op: "bookmark" | "follow";
  id: string;
  next: string;
  remove: boolean;
  children?: React.ReactNode;
}) {
  const [active, setActive] = useState(!remove);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const action = op === "bookmark" ? "Save" : "Follow";
  const removal = op === "bookmark" ? "Unsave" : "Unfollow";

  function toggle() {
    if (pending) return;
    const previous = active;
    const desired = !previous;
    setActive(desired);
    setMessage("");
    startTransition(async () => {
      const form = new FormData();
      form.set("op", op);
      form.set("id", id);
      form.set("next", next);
      form.set("inline", "1");
      if (!desired) form.set("remove", "1");
      try {
        await act(form);
        setMessage(desired ? "Saved" : "Removed");
      } catch {
        setActive(previous);
        setMessage("Could not save. Try again.");
      }
    });
  }

  return <div className="optimistic-action"><button type="button" className="btn" aria-pressed={active} disabled={pending} onClick={toggle}>{pending ? "Saving…" : active ? removal : action}</button><span className="sr-only" role="status" aria-live="polite">{message}</span></div>;
}
