"use client";
import { useState } from "react";
import { Check, X } from "lucide-react";
import type { Block } from "../lib/post";

// Answers stay on the reader's screen. Nothing is sent or counted.
export function Quiz({ quiz }: { quiz: Extract<Block, { type: "quiz" }> }) {
  const [picked, pick] = useState<number | null>(null);
  const answer = picked === null ? null : quiz.options[picked];
  return (
    <div className="post-quiz tone-green">
      <span className="post-tag">Quick quiz</span>
      <h3>{quiz.question}</h3>
      <div>
        {quiz.options.map((x, i) => (
          <button type="button" key={x.text} aria-pressed={picked === i} className={picked === i ? (x.correct ? "right" : "wrong") : undefined} onClick={() => pick(i)}>
            <i aria-hidden="true">{picked === i ? (x.correct ? <Check size={17} /> : <X size={17} />) : "ABCD"[i]}</i>{x.text}
          </button>
        ))}
      </div>
      <p role="status">{answer && <><b>{answer.correct ? "Yes!" : "Not quite."}</b> {answer.reply}</>}</p>
    </div>
  );
}
