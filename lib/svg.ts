import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
const elements = new Set(
  "svg g path rect circle ellipse line polyline polygon title desc defs clipPath text".split(" "),
);
const attrs = new Set(
  "xmlns viewBox width height x y x1 y1 x2 y2 d points cx cy r rx ry fill fill-rule fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray clip-rule clip-path opacity transform preserveAspectRatio role aria-label class id text-anchor font-size font-weight pathLength".split(
    " ",
  ),
);
export function sanitize(svg: string) {
  if (svg.length > 500000 || /<!|<\?(?!xml\s)|&|[\x00-\x08]/i.test(svg))
    throw Error("Unsafe SVG");
  const doc = new DOMParser({
    onError() {
      throw Error("Malformed SVG");
    },
  }).parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (
    !root ||
    root.tagName !== "svg" ||
    root.getAttribute("xmlns") !== "http://www.w3.org/2000/svg"
  )
    throw Error("SVG namespace required");
  const nodes = doc.getElementsByTagName("*");
  if (nodes.length > 5000) throw Error("Too many nodes");
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes.item(i)!;
    if (!elements.has(n.tagName) || n.namespaceURI !== root.namespaceURI)
      throw Error("Unsupported SVG element");
    for (let j = 0; j < n.attributes.length; j++) {
      const a = n.attributes.item(j)!;
      if (
        !attrs.has(a.name) ||
        (a.name === "xmlns" && a.value !== root.namespaceURI) ||
        (a.name !== "xmlns" &&
          (!/^[\w\s.,+%#()\-]*$/.test(a.value) ||
            (/url|javascript|expression/i.test(a.value) &&
              !(a.name === "clip-path" && /^url\(#[\w.-]+\)$/.test(a.value)))))
      )
        throw Error("Unsafe SVG attribute");
    }
  }
  return new XMLSerializer().serializeToString(root);
}
// Logo files from company sites carry editor leftovers and simple colour styles.
// This turns the styles into plain attributes, so the logo looks the same.
// The result still has to pass sanitize(). Anything unusual is refused.
const paint = new Set("fill fill-rule fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray clip-rule clip-path opacity".split(" "));
const harmless = new Set(["display:block", "isolation:isolate", "overflow:visible"]);
function declarations(css: string) {
  return css.split(";").map((x) => x.trim()).filter(Boolean).flatMap((x) => {
    const [name, ...rest] = x.split(":"), key = name.trim().toLowerCase(), value = rest.join(":").trim();
    if (harmless.has(`${key}:${value}`)) return [];
    if (!paint.has(key) || !value || value.includes("!")) throw Error(`Unsupported logo style: ${key}`);
    return [[key, value] as const];
  });
}
export function sanitizeLogo(svg: string) {
  if (svg.length > 500000) throw Error("Unsafe SVG");
  const doc = new DOMParser({ onError() { throw Error("Malformed SVG"); } }).parseFromString(
    svg.replace(/^\uFEFF?\s*(<\?xml[^>]*\?>)?/, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>[]*(\[[^\]]*\])?[^>]*>/i, "").trim(),
    "image/svg+xml",
  );
  const all = Array.from(doc.getElementsByTagName("*"));
  const rules: { name: string; set: (readonly [string, string])[] }[] = [];
  for (const style of all.filter((x) => x.tagName === "style")) {
    const css = (style.textContent || "").replace(/\/\*[\s\S]*?\*\//g, "");
    const rest = css.replace(/([^{}]+)\{([^{}]*)\}/g, (_, selectors: string, body: string) => {
      for (const selector of selectors.split(",").map((x) => x.trim())) {
        if (!/^\.[\w-]+$/.test(selector)) throw Error(`Unsupported logo style: ${selector}`);
        rules.push({ name: selector.slice(1), set: declarations(body) });
      }
      return "";
    });
    if (rest.trim()) throw Error("Unsupported logo style");
    style.parentNode!.removeChild(style);
  }
  const root = doc.documentElement;
  for (const el of all) {
    const classes = (el.getAttribute("class") || "").split(/\s+/);
    const styles = [...rules.filter((r) => classes.includes(r.name)).flatMap((r) => r.set), ...declarations(el.getAttribute("style") || "")];
    for (const [key, value] of styles) el.setAttribute(key, value);
    for (const a of Array.from(el.attributes))
      if (["class", "style", "version", "xml:space", "xmlns:xlink", "enable-background", "overflow"].includes(a.name) || a.name.startsWith("data-") || (a.name === "id" && !/^[\w.-]+$/.test(a.value)))
        el.removeAttribute(a.name);
  }
  if (root?.getAttribute("viewBox")) root.removeAttribute("preserveAspectRatio");
  return sanitize(new XMLSerializer().serializeToString(doc));
}
