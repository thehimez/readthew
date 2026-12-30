import { notFound, permanentRedirect } from "next/navigation";
import { base, contentContext, context, publicContext, requestTime } from "../../lib/db";
import { findStory, library, publicLibrary, pathFor, Story } from "../../lib/content";
import {
  Shell,
  Home,
  Reader,
  Section,
  Heading,
  Cards,
  Radar,
  Action,
  Login,
} from "../ui";
import { act } from "../actions";
import type { Metadata } from "next";
type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | undefined>>;
};
const copy: Record<string, string> = {
  about:
    "W examines startups, compares products and investigates unsolved customer problems. Our research is for readers, builders and founders.",
  "editorial-policy":
    "We separate documented facts, company claims, opinions and unverified details. Editors review research, links and usage rights before publication. AI can organize supplied research. A human editor approves each story.",
  privacy:
    "We use Google account information for sign-in, bookmarks and access. We record reading events with a session identifier. Founder materials are shared with potential investors only with consent. Contact us to request access or deletion.",
  terms:
    "Use W for personal research. Keep your account secure and respect attribution and access restrictions. Do not redistribute protected research or automate bulk collection.",
  disclaimer:
    "W publishes research and opinions for information only. Check claims independently before making decisions. W does not collect investments or guarantee funding.",
  corrections:
    "Send the story URL, disputed passage and supporting evidence to the editorial team. We review submissions and update verified errors.",
  contact:
    "Reach the editorial team about research, corrections, contributions or enterprise access.",
};
const routes: Record<string, string> = {
  discover: "Discover startups",
  comparisons: "Comparisons",
  breakdowns: "Startup breakdowns",
  perspectives: "Perspectives",
  gaps: "Find the gaps",
  search: "Search W",
  membership: "Choose your edge",
  account: "My W",
  saved: "Saved articles",
  unlocked: "Unlocked gaps",
  tracking: "My applications",
  funding: "Tell us what you’re building",
  companies: "Companies",
};
const title = (name: string) =>
  Object.hasOwn(routes, name)
    ? routes[name]
    : name.replaceAll("-", " ").replace(/^./, (x) => x.toUpperCase());
const privatePages = [
  "account",
  "saved",
  "tracking",
  "unlocked",
  "funding",
  "search",
];
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path = [] } = await params,
    [p = "", id] = path,
    { cfg } = await publicContext();
  const s = id && ["articles", "gaps"].includes(p) ? await findStory(id) : null;
  const name =
    s?.seo_title ||
    s?.title ||
    (p ? title(p) : "Big ideas. Before they’re big.");
  const description =
    s?.seo_description ||
    s?.summary ||
    "Discover startups. Understand their edge. Find the gaps.";
  const images = s?.hero && s.cover
    ? [{ url: `${base}/share/${s.slug}.png?v=${s.cover.slice(-12, -4)}`, width: 1200, height: 630, alt: `${s.title}. ${s.hero.alt}` }]
    : undefined;
  const canonical = base + "/" + path.map(encodeURIComponent).join("/");
  const index =
    !privatePages.includes(p) &&
    (p === "gaps" ? cfg.index_gaps && cfg.demo : s ? cfg.index_articles : true);
  return {
    title: name + " | W",
    description,
    alternates: { canonical },
    robots: { index: !!index, follow: !privatePages.includes(p) },
    openGraph: {
      title: name,
      description,
      url: canonical,
      type: s ? "article" : "website",
      ...(images && { images }),
    },
    twitter: images
      ? { card: "summary_large_image", title: name, description, images }
      : { card: "summary", title: name, description },
  };
}
function Structured({ s }: { s?: Story }) {
  const url = s ? base + pathFor(s) : base;
  const entries = [
    { "@type": "Organization", name: "W", url: base },
    ...(s
      ? [
          {
            "@type": "Article",
            headline: s.title,
            description: s.summary,
            datePublished: s.published_at,
            url,
            ...(s.author && {
              author: { "@type": s.author.type, name: s.author.name },
              publisher: { "@type": "Organization", name: "W", url: base },
              mainEntityOfPage: url,
              ...(s.cover && { image: `${base}/share/${s.slug}.png` }),
            }),
          },
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "W", item: base },
              { "@type": "ListItem", position: 2, name: s.title, item: url },
            ],
          },
        ]
      : []),
  ];
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": entries,
        }).replaceAll("<", "\\u003c"),
      }}
    />
  );
}
async function PageBody({
  p,
  id,
  q,
}: {
  p: string;
  id?: string;
  q: Record<string, string | undefined>;
}) {
  const isPrivate = privatePages.includes(p) || p === "membership";
  const { db, user, cfg, member } = await contentContext(isPrivate);
  if (!p)
    return (
      <>
        <Structured />
        <Home cat={q.cat} />
      </>
    );
  if (id && ["articles", "gaps"].includes(p)) {
    const s = await findStory(id);
    if (!s && db) {
      const { data } = await db
        .from("redirects")
        .select("stories(slug,kind,status,published_at)")
        .eq("slug", id)
        .maybeSingle();
      const target = data?.stories as unknown as Story & { status: string };
      if (
        target?.status === "published" &&
        Date.parse(target.published_at!) <= requestTime()
      )
        permanentRedirect(pathFor(target));
    }
    if (!s || pathFor(s) !== "/" + p + "/" + id) notFound();
    return (
      <>
        <Structured s={s} />
        <Reader s={s} />
      </>
    );
  }
  if (id && p !== "companies") notFound();
  if (Object.hasOwn(copy, p))
    return (
      <section className="narrow">
        <Heading title={title(p)} sub={copy[p]} />
        <a className="blue" href="mailto:hello@readthew.com">
          hello@readthew.com ↗
        </a>
      </section>
    );
  if (!Object.hasOwn(routes, p)) notFound();
  const heading = <Heading title={title(p)} />;
  if (p === "membership") {
    const plans = db
      ? (await db.from("plans").select("*").order("credits")).data
      : [];
    return (
      <>
        {cfg.demo ? (
          <Heading
            title="W Early Access"
            sub="All published research is open. No account or payment required."
          />
        ) : (
          heading
        )}
        {!user ? (
          <Login next="/account" />
        ) : (
          <a href="/account" className="btn">
            My W
          </a>
        )}
        {!cfg.demo && (
          <div className="cards">
            {plans?.map((x) => (
              <section className="card card-body" key={x.id}>
                <h3>W {x.id}</h3>
                {cfg.pricing && (
                  <h2>
                    {x.monthly != null ? "₹" + x.monthly + "/mo " : ""}
                    {x.annual
                      ? "₹" + x.annual + "/yr"
                      : x.id === "Enterprise"
                        ? "Custom pricing"
                        : ""}
                  </h2>
                )}
                <p>
                  {x.credits ?? "Custom"} monthly unlocks ·{" "}
                  {x.hours ? x.hours + " hours" : "Active membership"} ·{" "}
                  {x.library ? "Gap library" : "Article unlocks only"}
                </p>
                {x.id !== "Free" && (
                  <Action op="interest" id={x.id} next="/membership">
                    Register interest
                  </Action>
                )}
              </section>
            ))}
          </div>
        )}
      </>
    );
  }
  if (p === "funding" && (!cfg.funding || !cfg.applications))
    return (
      <Heading
        title="Applications closed"
        sub="New submissions are currently paused."
      />
    );
  if (privatePages.includes(p) && p !== "search" && !user)
    return (
      <>
        {heading}
        <Login next={"/" + p} />
      </>
    );
  const { stories, companies, followed, saved, show } = user ? await library() : await publicLibrary();
  if (p === "companies" && id) {
    const c = companies.find((x) => x.domain === id);
    if (!c) notFound();
    return (
      <>
        <Heading title={c.name} sub={c.description} kicker={c.category} />
        <div className="row">
          <a className="btn" href={"https://" + c.domain}>
            Website ↗
          </a>
          <Action
            op="follow"
            id={id}
            next={"/companies/" + id}
            remove={followed.includes(id)}
          >
            {followed.includes(id) ? "Unfollow" : "Follow"}
          </Action>
        </div>
        <Section title="Coverage">
          <Cards
            items={stories.filter(
              (s) => s.domains.includes(id) && (show || s.kind !== "Gap"),
            )}
          />
        </Section>
      </>
    );
  }
  if (p === "saved")
    return (
      <>
        {heading}
        <Cards items={stories.filter((s) => saved.includes(s.id))} />
      </>
    );
  if (p === "account" || p === "unlocked") {
    const unlocks = (
      await db!
        .from("gap_unlocks")
        .select("*")
        .eq("user_id", user!.id)
        .order("expires_at", { ascending: false })
    ).data;
    return (
      <div className="narrow stack">
        {heading}
        {q.notice && (
          <b>
            {q.notice === "thanks"
              ? "Thank you. Your response was recorded."
              : q.notice === "locked"
                ? "Unlock unavailable. Check the article and your remaining credits."
                : "Please try again later."}
          </b>
        )}
        <strong>
          {user!.email} · {cfg.demo ? "Early access" : "W " + member?.tier}
        </strong>
        {!cfg.demo && (
          <p>
            {member?.allowance == null
              ? "Unlimited"
              : Math.max(0, member.allowance - member.spent)}{" "}
            credits remaining this month
          </p>
        )}
        <div className="row wraprow">
          {["saved", "unlocked", "tracking", "membership"].map((x) => (
            <a key={x} className="btn" href={"/" + x}>
              {title(x)}
            </a>
          ))}
          <Action op="logout">Sign out</Action>
        </div>
        <h2>Gap history</h2>
        {unlocks?.map((x) => {
          const s = stories.find((s) => s.id === x.gap);
          return (
            s && (
              <a key={x.gap} href={pathFor(s)}>
                {s.title} ·{" "}
                {Date.parse(x.expires_at) > requestTime() &&
                (!["Elite", "Enterprise"].includes(x.plan) ||
                  member?.tier === x.plan)
                  ? "Expires"
                  : "Expired"}{" "}
                {new Date(x.expires_at).toUTCString()}
              </a>
            )
          );
        })}
        {!unlocks?.length && "No unlocks yet."}
        <Radar items={companies.filter((c) => followed.includes(c.domain))} />
        <form action={act} className="stack">
          <label>
            Feedback
            <textarea required maxLength={3000} name="message" />
          </label>
          <button className="btn primary" name="op" value="feedback">
            Send feedback
          </button>
        </form>
      </div>
    );
  }
  if (p === "funding")
    return (
      <form className="stack narrow" action={act}>
        {heading}
        <p>
          W can introduce founders to potential investors. We do not collect
          funds or guarantee investment.
        </p>
        {q.notice && (
          <b>
            Check your details and provide two different Google Drive links.
          </b>
        )}
        {Object.entries({
          founder: "Founder name",
          email: "Contact email",
          startup: "Startup name",
          website: "Website or demo",
          location: "Location",
          industry: "Industry",
          team: "Founding team",
          edge: "Competitive edge",
          use: "Use of funds",
          deck: "Pitch deck link (optional)",
          stage: "Startup stage",
          problem: "Customer problem and solution",
          traction: "Traction",
          raise: "Funding sought and use of funds",
          intro: "Founder introduction · Google Drive video",
          why: "Why are you building this? · Google Drive video",
        }).map(([k, v]) => (
          <label key={k}>
            {v}
            <input
              name={k}
              type={
                k === "email"
                  ? "email"
                  : ["intro", "why", "website", "deck"].includes(k)
                    ? "url"
                    : "text"
              }
              required={!["website", "deck"].includes(k)}
            />
          </label>
        ))}
        <label>
          <input name="consent" type="checkbox" required />I consent to sharing
          my application materials with potential investors.
        </label>
        <button className="btn primary" name="op" value="apply">
          Submit application
        </button>
      </form>
    );
  if (p === "tracking") {
    const apps = (
      await db!
        .from("founder_applications")
        .select(
          "id,status,payload,founder_application_history(status,message,created_at)",
        )
        .eq("user_id", user!.id)
    ).data;
    return (
      <>
        {heading}
        {apps?.map((a) => (
          <section className="card card-body" key={a.id}>
            <h3>
              {a.payload.startup} · {a.status}
            </h3>
            {a.founder_application_history.map((h) => (
              <p key={h.created_at}>
                {h.status} · {h.message}
              </p>
            ))}
          </section>
        ))}
        {!apps?.length && "No submissions yet."}
      </>
    );
  }
  if (p === "gaps" && !show)
    return (
      <>
        {heading}
        <p>Open a comparison or breakdown to unlock its related gaps.</p>
        <a className="btn primary" href="/comparisons">
          Explore comparisons
        </a>
      </>
    );
  const term = String(q.q || "").toLowerCase(),
    page = Math.max(1, Number.parseInt(q.page || "1") || 1);
  const kind = (
    {
      comparisons: "Comparison",
      gaps: "Gap",
      perspectives: "Perspective",
      breakdowns: "Breakdown",
    } as Record<string, string>
  )[p];
  const list = stories.filter(
    (s) =>
      (show || s.kind !== "Gap") &&
      (!kind || s.kind === kind) &&
      [s.title, s.category, s.summary, ...s.domains, ...(s.tags || [])]
        .join(" ")
        .toLowerCase()
        .includes(term),
  );
  const cs = companies.filter((c) =>
    [c.name, c.category, c.description, c.domain]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  return (
    <>
      {heading}
      <form className="row">
        <input
          className="query"
          aria-label="Search"
          name="q"
          placeholder="Search companies, industries and stories"
          defaultValue={q.q}
        />
        <button className="btn primary">Search</button>
      </form>
      {!kind && (
        <Section title="Companies">
          <Radar items={cs.slice((page - 1) * 12, page * 12)} />
        </Section>
      )}
      <Section title={kind || "Latest stories"}>
        <Cards items={list.slice((page - 1) * 12, page * 12)} />
      </Section>
      {[page - 1, page + 1].map(
        (n) =>
          n > 0 &&
          (n < page ||
            Math.max(list.length, kind ? 0 : cs.length) > page * 12) && (
            <a
              key={n}
              className="btn"
              href={"?page=" + n + "&q=" + encodeURIComponent(term)}
            >
              {n < page ? "Previous" : "Next"}
            </a>
          ),
      )}
      {p === "comparisons" && (
        <a
          className="btn"
          href="mailto:hello@readthew.com?subject=Comparison%20suggestion"
        >
          Suggest a comparison
        </a>
      )}
    </>
  );
}
export default async function Page({ params, searchParams }: Props) {
  const { path = [] } = await params;
  if (path.length > 2) notFound();
  const route = path[0] || "";
  if (route && !Object.hasOwn(routes, route) && route !== "articles") notFound();
  if (route === "articles" || (route === "gaps" && path[1])) {
    if (!path[1]) notFound();
    const story = await findStory(path[1]);
    if (!story || pathFor(story) !== "/" + route + "/" + path[1]) notFound();
  }
  if (route === "companies" && path[1]) {
    const { companies } = await publicLibrary();
    if (!companies.some((company) => company.domain === path[1])) notFound();
  }
  const needsQuery = !route || ["discover", "comparisons", "gaps", "perspectives", "breakdowns", "companies", "membership", "account", "unlocked", "funding", "search"].includes(route);
  const q: Record<string, string | undefined> = needsQuery ? await searchParams : {};
  const content = (
    <Shell page={route}>
      <PageBody p={route} id={path[1]} q={q} />
    </Shell>
  );
  return content;
}
