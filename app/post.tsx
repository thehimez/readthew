import type { Story } from "../lib/content";
import { readingMinutes, type Block, type Post } from "../lib/post";
import { Copy } from "./client";

type Sources = Post["sources"];
// Every SVG here has passed sanitize() in lib/post.ts.
export function Art({ svg, alt, className = "" }: { svg: string; alt?: string; className?: string }) {
  return <div className={"post-art " + className} {...(alt ? { role: "img", "aria-label": alt } : { "aria-hidden": true })} dangerouslySetInnerHTML={{ __html: svg }} />;
}
function Cite({ n, sources }: { n: number; sources: Sources }) {
  const links = sources[n - 1];
  return links.map((s, i) => {
    const mark = n + (links.length > 1 ? "abcde"[i] : "");
    return <a className="post-cite" key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`Source ${mark}: ${s.title} (opens in a new tab)`}>[{mark}]</a>;
  });
}
function Text({ children, sources }: { children: string; sources: Sources }) {
  return children.split(/(\*\*.+?\*\*|\[\d+\])/g).map((part, i) =>
    /^\*\*.+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong>
      : /^\[\d+\]$/.test(part) ? <Cite key={i} n={Number(part.slice(1, -1))} sources={sources} />
        : part);
}
// Explicit roles keep table semantics when CSS turns the rows into cards.
function CardTable({ block, sources }: { block: Extract<Block, { type: "cards" }>; sources: Sources }) {
  return (
    <table className="post-ideas" role="table" aria-label={block.label}>
      <thead role="rowgroup">
        <tr role="row">{block.columns.map((c) => <th role="columnheader" scope="col" key={c}>{c}</th>)}</tr>
      </thead>
      <tbody role="rowgroup">
        {block.items.map((x, i) => (
          <tr role="row" key={x.title}>
            <th role="rowheader" scope="row"><div className="post-idea">{x.icon && <Art svg={x.icon} className="post-icon" />}<div><h3>{block.numbered && i + 1 + ". "}{x.title}</h3><p><Text sources={sources}>{x.text}</Text></p></div></div></th>
            {x.cells.map((cell, j) => <td role="cell" key={j}><b aria-hidden="true">{block.columns[j + 1]}</b><Text sources={sources}>{cell}</Text></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function StepPath({ steps }: { steps: string[] }) {
  const label = `${steps.length} steps: ${steps.join(", then ")}.`;
  const draw = (wide: boolean) => (
    <svg className={wide ? "wide" : "tall"} viewBox={wide ? `0 0 ${steps.length * 190} 150` : `0 0 300 ${steps.length * 82 + 2}`} role="img" aria-label={label}>
      <path fill="none" stroke="var(--blue)" strokeWidth="4" d={(wide ? "M95 52" : "M42 42") + (wide ? "c60-46 130 46 190 0" : "c-26 28 26 54 0 82").repeat(steps.length - 1)} />
      {steps.map((step, i) => {
        const x = wide ? 95 + i * 190 : 42, y = wide ? 52 : 42 + i * 82, last = i === steps.length - 1;
        return (
          <g key={step}>
            <circle cx={x} cy={y} r="26" fill={last ? "#d9fa86" : "var(--card)"} stroke="var(--ink)" strokeWidth="4" />
            <text x={x} y={y + 8} textAnchor="middle" className={last ? "number last" : "number"}>{i + 1}</text>
            {wide ? <text x={x} y="118" textAnchor="middle">{step}</text> : <text x="86" y={y + 6}>{step}</text>}
          </g>
        );
      })}
    </svg>
  );
  return <div className="post-path">{draw(true)}{draw(false)}</div>;
}
function RecommendsBadge() {
  return (
    <svg className="post-badge" viewBox="0 0 214 52" role="img" aria-label="W Recommends">
      <rect x="1.5" y="1.5" width="211" height="49" rx="24.5" fill="#d9fa86" />
      <text x="20" y="37" fontSize="32" fontWeight="900" fill="#111">W</text>
      <rect x="54" y="31" width="6" height="6" fill="#ff4800" />
      <text x="74" y="33" fontSize="18" fontWeight="700" fill="#111">Recommends</text>
    </svg>
  );
}
function PostBlock({ block, sources }: { block: Block; sources: Sources }) {
  if (block.type === "cards") return <CardTable block={block} sources={sources} />;
  if (block.type === "path") return <StepPath steps={block.steps} />;
  if (block.type === "figure")
    return <figure className="post-figure"><Art svg={block.svg} alt={block.alt} />{block.caption && <figcaption><Text sources={sources}>{block.caption}</Text></figcaption>}</figure>;
  if ("items" in block) {
    const List = block.type === "list" ? "ul" : "ol";
    return <List className={"post-" + block.type}>{block.items.map((x) => <li key={x}><div><Text sources={sources}>{x}</Text></div></li>)}</List>;
  }
  return <p className={block.type === "p" ? undefined : "post-" + block.type}><Text sources={sources}>{block.text}</Text></p>;
}
export function PostPage({ story, post, save }: { story: Story; post: Post; save?: React.ReactNode }) {
  return (
    <article className="post">
      <header className="post-head">
        <div className="eyebrow post-accent"><a href="/perspectives">Perspectives</a> / {story.category}</div>
        <h1>{story.title}</h1>
        <p className="post-dek">{story.summary}</p>
        <div className="post-meta">
          <b>{post.author.name}</b>
          {story.published_at && <time dateTime={story.published_at}>{new Date(story.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</time>}
          <span>{readingMinutes(post)} min read</span>
        </div>
        <div className="row"><Copy />{save}</div>
      </header>
      <Art svg={post.hero.svg} alt={post.hero.alt} className="post-hero" />
      {post.sections.map((s) => (
        <section key={s.id} id={s.id} className={s.recommended ? "post-recommends" : undefined}>
          {s.recommended && <RecommendsBadge />}
          {s.heading && <h2>{s.heading}</h2>}
          {s.blocks.map((b, i) => <PostBlock key={i} block={b} sources={post.sources} />)}
        </section>
      ))}
      {post.sources.length > 0 && <section className="post-sources" id="sources">
        <h2>Sources</h2>
        <ol>
          {post.sources.map((links, i) => (
            <li key={i}>{links.map((s, j) => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{links.length > 1 && "abcde"[j] + ". "}{s.title} ↗</a>
            ))}</li>
          ))}
        </ol>
      </section>}
    </article>
  );
}
