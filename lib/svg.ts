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
// Logo files from company sites carry editor leftovers that don't change the drawing.
// Everything else still has to pass sanitize().
export const sanitizeLogo = (svg: string) =>
  sanitize(
    svg
      .replace(/^\uFEFF?\s*(<\?xml[^>]*\?>)?/, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<!DOCTYPE[^>[]*(\[[^\]]*\])?[^>]*>/i, "")
      .replace(/\s(?:version|xml:space|xmlns:xlink|enable-background|data-[\w-]+)=("[^"]*"|'[^']*')/g, "")
      .trim(),
  );
