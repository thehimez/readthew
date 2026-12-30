import { articleProof } from "../lib/origin";
import {
  ArrowUpRight,
  ArrowRight,
  Bookmark,
  House,
  Compass,
  Columns2,
  Lightbulb,
  UserRound,
} from "lucide-react";
import { Fragment, Suspense } from "react";
import { context, publicContext, signed, signedPublic, localLogin } from "../lib/db";
import { library, pathFor, Story, Company, body } from "../lib/content";
import { Tools, Copy, Track } from "./client";
import { act } from "./actions";
import { ArticleV2 } from "./article-v2";
import { OptimisticAction } from "./optimistic-action";
import { Art, PostPage } from "./post";
import type { Body } from "../supabase/functions/process-content-jobs/schema";
const nav = ["Discover", "Comparisons", "Gaps"];
export function Logo() {
  return (
    <a href="/" aria-label="W homepage" className="logo">
      W<i />
    </a>
  );
}
async function ShellActions({ authenticated = false }: { authenticated?: boolean }) {
  const { user, cfg } = authenticated ? await context() : await publicContext();
  return <a className="btn primary" href={user ? "/account" : cfg.demo ? "/discover" : "/membership"}>{user ? "My W" : "Join free"} <ArrowUpRight size={16} /></a>;
}
async function EarlyAccess({ enabled }: { enabled: boolean }) {
  const { cfg } = enabled ? await context() : await publicContext();
  if (!cfg.demo) return null;
  return <div className="early"><span className="early-copy"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1v22M1 12h22M4.2 4.2l15.6 15.6M19.8 19.8 4.2 4.2" /></svg>Early access is open. Read everything for free.</span><a href="/discover" className="btn early-cta">Explore W <ArrowUpRight size={16} /></a></div>;
}
function MainLoading() {
  return <div className="page-stream-loading" role="status" aria-live="polite"><span className="stream-loading-line short"/><span className="stream-loading-line title"/><span className="stream-loading-line"/><span className="stream-loading-line medium"/><span className="stream-loading-line short"/><span className="sr-only">Loading publication content</span></div>;
}
export function Shell({
  children,
  page,
  authenticated = false,
}: {
  children: React.ReactNode;
  page: string;
  authenticated?: boolean;
}) {
  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <Logo />
          <nav className="nav">
            {nav.map((n) => (
              <a
                key={n}
                className={page === n.toLowerCase() ? "active" : ""}
                href={"/" + n.toLowerCase()}
              >
                {n}
              </a>
            ))}
          </nav>
          <div className="header-right">
            <Tools />
            <Suspense fallback={<span className="header-cta-placeholder" aria-hidden="true"/>}><ShellActions authenticated={authenticated}/></Suspense>
          </div>
        </div>
      </header>
      <main className="wrap">
        {/* demo state and page body stream independently beneath the global navigation */}
        <Suspense fallback={null}><EarlyAccess enabled={authenticated}/></Suspense>
        <Suspense fallback={<MainLoading/>}>{children}</Suspense>

      </main>
      <footer className="wrap">
        <Logo />
        {[
          "About",
          "Breakdowns",
          "Perspectives",
          "Membership",
          "Saved",
          "Editorial policy",
          "Privacy",
          "Terms",
          "Disclaimer",
          "Corrections",
          "Contact",
          ...(authenticated ? ["Studio"] : []),
        ].map((n) => (
          <a key={n} href={"/" + n.toLowerCase().replaceAll(" ", "-")}>
            {n}
          </a>
        ))}
      </footer>
      <nav className="mobile-nav">
        {["Home", ...nav, "Account"].map((n, i) => {
          const Icon = [House, Compass, Columns2, Lightbulb, UserRound][i];
          return (
            <a
              key={n}
              className={page === (i ? n.toLowerCase() : "") ? "active" : ""}
              href={i ? "/" + n.toLowerCase() : "/"}
            >
              <Icon size={18} />
              {n}
            </a>
          );
        })}
      </nav>
    </>
  );
}
export async function Action({
  op,
  id,
  next,
  origin,
  remove,
  children,
}: {
  op: string;
  id?: string;
  next?: string;
  origin?: string;
  remove?: boolean;
  children: React.ReactNode;
}) {
  const { user } = await context();
  if (user && id && next && (op === "bookmark" || op === "follow"))
    return <OptimisticAction op={op} id={id} next={next} remove={remove || false}>{children}</OptimisticAction>;
  return (
    <form action={act}>
      {origin && id && user && (
        <input
          type="hidden"
          name="proof"
          value={articleProof(user.id, origin, id)}
        />
      )}
      <input type="hidden" name="op" value={op} />
      {Object.entries({
        id,
        next,
        origin,
        remove: remove ? "1" : undefined,
      }).map(
        ([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />,
      )}
      <button className="btn">{children}</button>
    </form>
  );
}
export function Login({ next }: { next: string }) {
  return (
    <a
      className="btn primary"
      href={"/auth/login?next=" + encodeURIComponent(next)}
    >
      {localLogin ? "Local sign-in" : "Continue with Google"}{" "}
      <ArrowUpRight size={16} />
    </a>
  );
}
export function Heading({
  title,
  sub,
  kicker = "W / INTELLIGENCE",
}: {
  title: string;
  sub?: string;
  kicker?: string;
}) {
  return (
    <div className="pagehead">
      <div className="eyebrow blue">{kicker}</div>
      <h1>
        {title}
        <span className="blue">.</span>
      </h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}
function Mark({ company: c }: { company: Company }) {
  return (
    <div className="cover-logo">
      {c.logo ? <img src={c.logo} alt={c.name + " logo"} loading="lazy" decoding="async" /> : c.name[0]}
    </div>
  );
}
export async function Cover({ s, gap = false, priority = false }: { s?: Story; gap?: boolean; priority?: boolean }) {
  if (s?.hero) return <Art svg={s.hero.svg} className={s.hero.tone ? "tone-" + s.hero.tone : ""} />;
  if (s?.cover) {
    const src = await signedPublic("covers", s.cover);
    return <img src={src} alt={s.title} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" />;
  }
  if (gap || s?.kind === "Gap")
    return (
      <svg viewBox="0 0 300 145" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <rect
            key={i}
            x={16 + (i % 6) * 45}
            y={8 + Math.floor(i / 6) * 45}
            width="39"
            height="38"
            rx="6"
            fill={i === 9 ? "#d1ff48" : "#303030"}
            stroke="#555"
          />
        ))}
        <circle
          cx="171"
          cy="72"
          r="38"
          fill="none"
          stroke="#d1ff48"
          strokeWidth="3"
          strokeDasharray="6 6"
        />
      </svg>
    );
  const { companies } = await library();
  const cs =
    s?.domains
      .map((d) => companies.find((c) => c.domain === d))
      .filter((c): c is Company => !!c) || [];
  return (
    <div className="cover-grid">
      {cs.length ? (
        cs.map((c, i) => (
          <Fragment key={c.domain}>
            {i === 1 && cs.length === 2 && <span className="cover-vs">VS</span>}
            <div className="cover-unit">
              <Mark company={c} />
              {c.name}
            </div>
          </Fragment>
        ))
      ) : (
        <strong className="text-5xl">W.</strong>
      )}
    </div>
  );
}
export async function Cards({ items }: { items: Story[] }) {
  const { saved } = await library();
  return items.length ? (
    <div className="cards">
      {items.map((s) => (
        <article className="card story" key={s.id}>
          <a href={pathFor(s)}>
            <div className={"story-art " + (s.kind === "Gap" ? "gap-art" : "")}>
              <Cover s={s} />
            </div>
            <div className="card-body">
              <div className="eyebrow blue">
                {s.kind} / {s.category}
              </div>
              <h3>{s.title}</h3>
              <p>{s.summary}</p>
            </div>
          </a>
          <div className="card-meta">
            <span>
              {s.published_at
                ? new Date(s.published_at).toLocaleDateString("en-IN")
                : "Illustrative story"}
            </span>
            <Action
              op="bookmark"
              id={s.id}
              next={pathFor(s)}
              remove={saved.includes(s.id)}
            >
              <Bookmark
                size={15}
                fill={saved.includes(s.id) ? "currentColor" : "none"}
              />
              {saved.includes(s.id) ? "Saved" : "Save"}
            </Action>
          </div>
        </article>
      ))}
    </div>
  ) : (
    <p className="muted">No matching stories yet.</p>
  );
}
export function Radar({ items }: { items: Company[] }) {
  return (
    <div className="compact-radar">
      {items.map((c) => (
        <a
          className="radar-item"
          key={c.domain}
          href={"/companies/" + c.domain}
        >
          <Mark company={c} />
          <div>
            <div className="eyebrow muted">{c.category}</div>
            <h3>{c.name}</h3>
            <p>{c.description}</p>
          </div>
          <ArrowUpRight />
        </a>
      ))}
    </div>
  );
}
export function Section({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="section">
      <div className="section-title">
        <h2>
          {title}
          <span className="blue">.</span>
        </h2>
        {href && (
          <a className="blue" href={href}>
            View all ↗
          </a>
        )}
      </div>
      {children}
    </section>
  );
}
export async function Home({ cat }: { cat?: string }) {
  const { cfg } = await publicContext(),
    { stories, companies, show } = await library();
  const items = stories.filter((s) => !cat || s.category === cat),
    comps = items.filter((s) => s.kind === "Comparison"),
    gaps = show ? items.filter((s) => s.kind === "Gap") : [],
    breakdowns = items.filter((s) => s.kind === "Breakdown"),
    radar = companies.filter((c) => !cat || c.category === cat);
  // The newest illustrated post leads the homepage. A filter lists it with the rest.
  const lead = cat ? undefined : items.find((s) => s.hero);
  const perspectives = items.filter((s) => s.kind === "Perspective" && s !== lead);
  // Once there is something to read, sections with nothing in them stay hidden.
  const has = (list: unknown[]) => list.length > 0 || !items.length;
  const a = comps.find((s) => s.featured) || comps[0],
    g = gaps.find((s) => s.featured) || gaps[0];
  return (
    <>
      <Track event="home" subject="/" />
      <section className="home-intro">
        <div className="eyebrow muted">THE DAILY DROP</div>
        <h1>
          Big ideas.
          <br />
          <span>Before they’re big.</span>
        </h1>
        <p>Discover startups. Understand their edge. Find the gaps.</p>
      </section>
      <div className="filters">
        {[
          ...new Set([
            "",
            "AI",
            "SaaS",
            "Fintech",
            "Robotics",
            "Consumer",
            ...stories.map((s) => s.category),
          ]),
        ].map((c) => (
          <a
            key={c}
            className={"filter " + ((cat || "") === c ? "active" : "")}
            href={c ? "/?cat=" + encodeURIComponent(c) : "/"}
          >
            {c || "Trending"}
          </a>
        ))}
      </div>
      {lead && (
        <a className="home-lead" href={pathFor(lead)}>
          <Cover s={lead} />
          <div>
            <span className="eyebrow post-accent">New / {lead.category}</span>
            <h2>{lead.title}</h2>
            <p>{lead.summary}</p>
            <span className="tile-link">Read the story <ArrowRight size={17} /></span>
          </div>
        </a>
      )}
      {has([...comps, ...gaps]) && <div className="home-pair">
        {[a, g].map((s, i) => (
          <a
            key={i}
            className={"home-tile " + (i ? "gap-tile" : "")}
            href={s ? pathFor(s) : i ? "/gaps" : "/comparisons"}
          >
            <div className="row between">
              <span className="eyebrow">
                {i ? "Gap of the day" : "Featured comparison"}
              </span>
              <ArrowUpRight />
            </div>
            <div className="tile-art">
              <Cover s={s} gap={!!i} priority />
            </div>
            <div>
              <h2>
                {i
                  ? g?.title || "What could you build next?"
                  : a?.domains
                      .map((d) => companies.find((c) => c.domain === d)?.name)
                      .filter(Boolean)
                      .join(" vs. ") ||
                    a?.title ||
                    "Explore comparisons"}
              </h2>
              <span className="tile-link">
                {i ? "Explore gap" : "Who has the edge?"}{" "}
                <ArrowRight size={17} />
              </span>
            </div>
          </a>
        ))}
      </div>}
      {perspectives.length > 0 && <Section title="Perspectives" href="/perspectives">
        <Cards items={perspectives.slice(0, 6)} />
      </Section>}
      {has(comps) && <Section title="Latest comparisons" href="/comparisons">
        <Cards items={comps.slice(0, 6)} />
      </Section>}
      {show && has(gaps) && (
        <Section title="Gaps worth exploring" href="/gaps">
          <Cards items={gaps.slice(0, 6)} />
        </Section>
      )}
      {has(radar) && <Section title="Startups worth knowing" href="/discover">
        <Radar items={radar.slice(0, 6)} />
      </Section>}
      {cfg.funding && (
        <section className="funding-banner">
          <div>
            <div className="eyebrow">For founders</div>
            <h2>Building something big?</h2>
            <p>Looking for investment for your startup?</p>
          </div>
          <a className="btn primary" href="/funding">
            Find investors ↗
          </a>
        </section>
      )}
      {has(breakdowns) && <Section title="Startup breakdowns" href="/breakdowns">
        <Cards items={breakdowns.slice(0, 6)} />
      </Section>}
      <section className="promo">
        <div>
          <h2>Stay one week ahead.</h2>Daily discoveries and independent
          comparisons.
        </div>
        <a className="btn" href="/membership">
          Explore membership →
        </a>
      </section>
    </>
  );
}
export function Prose({ data }: { data: Body }) {
  return (
    <div className="prose">
      {data.sections.map((s, i) => (
        <section key={i}>
          <h2>{s.heading}</h2>
          <div className="eyebrow blue">{s.label}</div>
          <p className="whitespace-pre-wrap">
            {s.text.split(/(\[\d+\])/g).map((part, j) =>
              /^\[\d+\]$/.test(part) &&
              data.refs[Number(part.slice(1, -1)) - 1] ? (
                <a key={j} className="blue" href={"#ref-" + part.slice(1, -1)}>
                  {part}
                </a>
              ) : (
                part
              ),
            )}
          </p>
        </section>
      ))}
      {!!data.matrix.length && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <tbody>
              {data.matrix.map((r, i) => (
                <tr key={i}>
                  {r.map((x, j) =>
                    i ? <td key={j}>{x}</td> : <th key={j}>{x}</th>,
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!!data.refs.length && (
        <>
          <h2>References</h2>
          <ol>
            {data.refs.map((x, i) => (
              <li id={"ref-" + (i + 1)} key={i}>
                <a className="blue" href={x.url} rel="noopener noreferrer">
                  {x.title} ↗
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
export async function Reader({ s }: { s: Story }) {
  const { db, user, cfg, member } = await context(),
    data = await body(s.id),
    { stories, companies, saved } = await library();
  const next = pathFor(s);
  const links =
    data && s.kind !== "Gap"
      ? db
        ? (
            await db.from("story_gap_links").select("gap").eq("story", s.id)
          ).data?.map((x) => x.gap)
        : ["creators"]
      : [];
  if (data?.post)
    return (
      <>
        <Track event={s.kind} subject={s.id} category={s.category} />
        <PostPage story={s} post={data.post} companies={companies} save={<Action op="bookmark" id={s.id} next={next} remove={saved.includes(s.id)}>{saved.includes(s.id) ? "Unsave" : "Save"}</Action>} />
      </>
    );
  return (
    <div className="article-layout">
      {data ? (
        <>
        <Track event={s.kind} subject={s.id} category={s.category} />
        <ArticleV2
          story={s}
          body={data}
          companies={companies.filter((c) => s.domains.includes(c.domain))}
          actions={<Action op="bookmark" id={s.id} next={next} remove={saved.includes(s.id)}>{saved.includes(s.id) ? "Unsave" : "Save"}</Action>}
          related={stories.filter((x) => links?.includes(x.id)).map((g) => (
            <section className="w-article-related" id="gaps" key={g.id}>
              <div><small>PROTECTED MARKET GAP</small><h2>{g.title}</h2><p>{g.summary}</p></div>
              {cfg.demo || !cfg.restrictions || member?.library ? <a href={pathFor(g)}>Read gap <ArrowUpRight size={15}/></a> : user ? <Action op="unlock" origin={s.id} id={g.id} next={pathFor(g)}>Check access · 1 credit if locked</Action> : <Login next={next}/>}
            </section>
          ))}
        />
        </>
      ) : <article className="article">
        <div className="eyebrow blue">
          {s.kind} / {s.category}
        </div>
        <h1>{s.title}</h1>
        <p className="dek">{s.summary}</p>
        <div className="row">
          <Copy />
          <Action
            op="bookmark"
            id={s.id}
            next={next}
            remove={saved.includes(s.id)}
          >
            {saved.includes(s.id) ? "Unsave" : "Save"}
          </Action>
        </div>
        {data ? (
          <>
            <Track event={s.kind} subject={s.id} category={s.category} />
            <div className="reader-cover">
              <Cover s={s} priority />
            </div>
            <Prose data={data} />
            {stories
              .filter((x) => links?.includes(x.id))
              .map((g) => (
                <section className="card card-body" key={g.id}>
                  <div className="eyebrow blue">Related market gap</div>
                  <h3>{g.title}</h3>
                  {cfg.demo || !cfg.restrictions || member?.library ? (
                    <a href={pathFor(g)}>Read gap →</a>
                  ) : user ? (
                    <Action
                      op="unlock"
                      origin={s.id}
                      id={g.id}
                      next={pathFor(g)}
                    >
                      Open gap · 1 credit if locked
                    </Action>
                  ) : (
                    <Login next={next} />
                  )}
                </section>
              ))}
          </>
        ) : (
          <div className="paywall">
            {!user ? (
              <Login next={next} />
            ) : s.kind === "Gap" && member?.library ? (
              <Action op="unlock" id={s.id} next={next}>
                Unlock with one credit
              </Action>
            ) : (
              <>
                <p>
                  {s.kind === "Gap"
                    ? "Unlock from a related article."
                    : "Free access begins " +
                      new Date(
                        Date.parse(s.published_at!) + cfg.delay_days * 86400000,
                      ).toLocaleDateString("en-IN")}
                </p>
                <a className="btn" href="/membership">
                  Membership
                </a>
              </>
            )}
          </div>
        )}
      </article>}
      {!data && <aside><h3>Companies</h3><Radar items={companies.filter((c) => s.domains.includes(c.domain))} /></aside>}
    </div>
  );
}
