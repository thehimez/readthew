export function destination(value: string | null) {
  if (!value || !/^\/(?![\/\\])/.test(value) || /[\x00-\x1f\\]/.test(value))
    return "/";
  const parsed = new URL(value, "https://readthew.com");
  return parsed.pathname.startsWith("//")
    ? "/"
    : parsed.pathname + parsed.search;
}
