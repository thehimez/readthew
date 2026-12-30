import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeLogo } from "../lib/svg";
test("company logos lose editor leftovers but unsafe files are still refused", () => {
  const clean = sanitizeLogo(`<?xml version="1.0"?><!-- Made in an editor --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xml:space="preserve" viewBox="0 0 9 9"><path data-name="a" fill="#f00" d="M0 0h9v9z"/></svg>`);
  assert.match(clean, /<path fill="#f00" d="M0 0h9v9z"\/>/);
  assert.doesNotMatch(clean, /DOCTYPE|data-name|xlink/);
  for (const inside of ["<script>1</script>", '<path onclick="a()"/>', '<image href="https://x.test/a.png"/>', '<path fill="url(https://x.test)"/>'])
    assert.throws(() => sanitizeLogo(`<svg xmlns="http://www.w3.org/2000/svg">${inside}</svg>`));
});
test("simple logo colours become attributes and other CSS is refused", () => {
  const logo = (css: string, body: string) => sanitizeLogo(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><defs><style>${css}</style></defs>${body}</svg>`);
  assert.match(logo(".a,.b{fill:#f00}.b{fill:#00f;}", '<path class="b" fill="#000" d="M0 0h9"/>'), /<path fill="#00f"/);
  assert.match(logo("", '<path style="fill:#0f0;display:block" d="M0 0h9"/>'), /fill="#0f0"/);
  for (const css of ["path{fill:red}", "@import 'https://x.test/a.css';", ".a{background:red}", ".a{fill:url(https://x.test)}"])
    assert.throws(() => logo(css, '<path class="a" d="M0 0h9"/>'));
});
