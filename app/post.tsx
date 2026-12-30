import { BadgeDollarSign, Brain, CalendarDays, Check, CodeXml, Crown, Database, Eye, FileText, Flag, Flame, Globe, Heart, Lightbulb, LockKeyhole, MessageCircle, Puzzle, Rocket, Search, Star, Store, Target, TriangleAlert, Trophy, Users, Zap, type LucideIcon } from "lucide-react";
import type { Company, Story } from "../lib/content";
import { readingMinutes, type Block, type iconNames, type Post } from "../lib/post";
import { Copy } from "./client";
import { Quiz } from "./quiz";

type Sources = Post["sources"];
type IconName = (typeof iconNames)[number];
const icons: Record<IconName, LucideIcon> = { alert: TriangleAlert, bolt: Zap, brain: Brain, calendar: CalendarDays, chat: MessageCircle, check: Check, code: CodeXml, crown: Crown, database: Database, eye: Eye, file: FileText, fire: Flame, flag: Flag, globe: Globe, heart: Heart, lightbulb: Lightbulb, lock: LockKeyhole, money: BadgeDollarSign, puzzle: Puzzle, rocket: Rocket, search: Search, shop: Store, star: Star, target: Target, trophy: Trophy, users: Users };
function Icon({ name }: { name: IconName }) {
  const Shape = icons[name];
  return <span className="post-chip" aria-hidden="true"><Shape size={22} strokeWidth={2.4} /></span>;
}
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
function Text({ children, sources }: { children: string; sources: Sources }): React.ReactNode {
  return children.split(/(==.+?==|\*\*.+?\*\*|\[\d+\])/g).map((part, i) =>
    /^==.+==$/.test(part) ? <mark key={i}><Text sources={sources}>{part.slice(2, -2)}</Text></mark>
      : /^\*\*.+\*\*$/.test(part) ? <strong key={i}><Text sources={sources}>{part.slice(2, -2)}</Text></strong>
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
function Versus({ block, sources, companies }: { block: Extract<Block, { type: "versus" }>; sources: Sources; companies: Company[] }) {
  const side = (name: string) => {
    const logo = companies.find((c) => c.name === name)?.logo;
    return <span className="post-side">{logo && <img src={logo} alt="" />}<b>{name}</b></span>;
  };
  return (
    <div className="post-versus">
      {block.items.map((x) => (
        <section key={x.title}>
          <h3><Icon name={x.icon} />{x.title}</h3>
          <div className="tone-green">{side(block.left)}<p><Text sources={sources}>{x.left}</Text></p></div>
          <div className="tone-peach">{side(block.right)}<p><Text sources={sources}>{x.right}</Text></p></div>
        </section>
      ))}
    </div>
  );
}
function Logo({ company }: { company?: Company }) {
  return company?.logo ? <span className="post-logo"><img src={company.logo} alt="" /></span> : null;
}
const LinkedIn = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zm1.78 13.02H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" /></svg>
);
function Founders({ block, sources, companies }: { block: Extract<Block, { type: "founders" }>; sources: Sources; companies: Company[] }) {
  const company = companies.find((c) => c.domain === block.company);
  return (
    <div className="post-founders tone-peach">
      <header><Logo company={company} /><div><span className="post-tag">Meet the founders</span><h3>{company?.name || block.company}</h3></div></header>
      {block.text && <p><Text sources={sources}>{block.text}</Text></p>}
      <ul>
        {block.people.map((x) => (
          <li key={x.name}>
            <div><strong>{x.name}</strong><span>{x.role}</span></div>
            {x.linkedin && <a href={x.linkedin} target="_blank" rel="noopener noreferrer" aria-label={`${x.name} on LinkedIn (opens in a new tab)`}><LinkedIn />LinkedIn</a>}
          </li>
        ))}
      </ul>
    </div>
  );
}
function Visit({ block, sources, companies }: { block: Extract<Block, { type: "visit" }>; sources: Sources; companies: Company[] }) {
  const company = companies.find((c) => c.domain === block.company);
  return (
    <aside className="post-visit tone-dark">
      <Logo company={company} />
      <p><Text sources={sources}>{block.text}</Text></p>
      <a href={"https://" + block.company} target="_blank" rel="noopener noreferrer"><Globe size={19} aria-hidden="true" />Visit {company?.name || block.company}</a>
    </aside>
  );
}
function PostBlock({ block, sources, companies }: { block: Block; sources: Sources; companies: Company[] }) {
  if (block.type === "facts")
    return <ul className="post-facts">{block.items.map((x) => <li key={x.label} className={"tone-" + x.tone}><Icon name={x.icon} /><strong>{x.value}</strong><span><Text sources={sources}>{x.label}</Text></span></li>)}</ul>;
  if (block.type === "callout")
    return <aside className={"post-callout tone-" + block.tone}><Icon name={block.icon} /><div><h3>{block.title}</h3><p><Text sources={sources}>{block.text}</Text></p></div></aside>;
  if (block.type === "versus") return <Versus block={block} sources={sources} companies={companies} />;
  if (block.type === "founders") return <Founders block={block} sources={sources} companies={companies} />;
  if (block.type === "visit") return <Visit block={block} sources={sources} companies={companies} />;
  if (block.type === "quiz") return <Quiz quiz={block} />;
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
// Logos sit on white because many of them can't be read on a dark page.
function Companies({ domains, companies }: { domains: string[]; companies: Company[] }) {
  return (
    <ul className="post-companies" aria-label="Companies in this post">
      {domains.map((d) => {
        const c = companies.find((x) => x.domain === d);
        return <li key={d}><a href={"https://" + d} target="_blank" rel="noopener noreferrer">{c?.logo && <span><img src={c.logo} alt="" /></span>}{c?.name || d}</a></li>;
      })}
    </ul>
  );
}
export function PostPage({ story, post, companies = [], save }: { story: Story; post: Post; companies?: Company[]; save?: React.ReactNode }) {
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
        {story.domains?.length > 0 && <Companies domains={story.domains} companies={companies} />}
        <div className="row"><Copy />{save}</div>
      </header>
      <Art svg={post.hero.svg} alt={post.hero.alt} className={"post-hero" + (post.hero.tone ? " tone-" + post.hero.tone : "")} />
      {post.sections.map((s) => (
        <section key={s.id} id={s.id} className={s.recommended ? "post-recommends" : undefined}>
          {s.recommended && <RecommendsBadge />}
          {s.heading && <h2>{s.icon && <Icon name={s.icon} />}{s.heading}</h2>}
          {s.blocks.map((b, i) => <PostBlock key={i} block={b} sources={post.sources} companies={companies} />)}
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
