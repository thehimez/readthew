import { Fields } from "./fields";
import { resolveStudioEditorId } from "../../lib/studio-editor-id";
import { AssetUpload } from "./asset-upload";
import { ContentEngineForm, EngineHero, LaunchBanner } from "./content-engine-form";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { context, observedStaff, staff, signed, sample } from "../../lib/db";
import { body } from "../../lib/content";
import {
  checks,
  editorTabs,
  ownerTabs,
  statuses,
} from "../../lib/policy";
import { promptText } from "../../lib/prompt";
import {
  filename,
  kinds,
} from "../../supabase/functions/process-content-jobs/schema";
import { Logo, Prose } from "../ui";
import { Copy, Refresh, ThemeToggle } from "../client";
import { change } from "./actions";
import { StudioShell } from "./studio-shell";
import { GenerationQueue, type QueueJob } from "./generation-queue";
import { ModeSwitch } from "./mode-switch";
import { AnalyticsChart } from "./analytics-chart";
import { AppearanceControls } from "./appearance-controls";
import { ContentTable } from "./content-table";
import { EditorShell } from "./editor-shell";
import { FormFeedback, SaveButton } from "./form-feedback";
import { ArticleV2 } from "../article-v2";
import { PostPage } from "../post";
import { LibraryScreen } from "./library-screen";
import { InboxScreen } from "./inbox-screen";
import { QueuePage } from "./queue-page";
import { ArrowUpRight, Settings as SettingsIcon, LayoutDashboard, FileText, BarChart3, Inbox, Library, Zap, Sparkles, CreditCard, Megaphone, Grid2X2, Users, Palette, ShieldCheck, AlertTriangle, Sun, Moon } from "lucide-react";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "W Studio",
  robots: { index: false, follow: false },
};
const href = (tab: string, id = "") =>
  "/studio?" + new URLSearchParams({ tab, id });
const primaryTabs = ["Overview", "Content", "Library", "Analytics", "Inbox", "Settings"];
const studioIcons = [LayoutDashboard, FileText, Library, BarChart3, Inbox, SettingsIcon];
function Input({
  name,
  label,
  value = "",
  type = "text",
  required = true,
}: {
  name: string;
  label?: string;
  value?: string | number;
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label || name.replaceAll("_", " ")}{required && <RequiredMark />}
      <input name={name} type={type} required={required} defaultValue={value} />
    </label>
  );
}
function RequiredMark() {
  return <span className="required-mark" aria-label="required"> *</span>;
}
function LibraryHome() {
  return <section className="card stack"><h2>Library</h2><p>Companies, logos, sources and editorial references used by your stories.</p><div className="library-links"><Link href={href("Companies")}>Companies <ArrowUpRight size={15}/></Link><Link href={href("Company assets")}>Company assets <ArrowUpRight size={15}/></Link><Link href={href("Sources")}>Sources & evidence <ArrowUpRight size={15}/></Link></div></section>;
}
async function SettingsSubsection({tab}:{tab:string}) {
  const {db,cfg}=await observedStaff(true);
  if(tab==="Membership & access") {
    const plans=(await db.from("plans").select("*").order("monthly").throwOnError()).data||[];
    return <section className="card stack"><h2>Membership & access</h2><p>Current authoritative plan configuration.</p>{plans.map(p=><div className="plan-row" key={p.id}><strong>W {p.id}</strong><span>₹{p.monthly??"Custom"} / month</span><span>{p.credits??"Custom"} gaps / month</span><span>{p.hours??"Entitlement term"} access hours</span></div>)}<p className="small muted">Plan editing and organization assignment continue through the existing Membership & access workspace.</p><Link className="btn" href={href("Membership & access")}>Open plan management</Link></section>;
  }
  return <section className="card stack"><h2>Advertising</h2><p>No advertising provider or campaign tables are configured. No ads are served.</p><div className="note">Advertising controls remain unavailable until a provider and campaign storage model are approved. The Studio will not enable a paid service from this interface.</div><p>Payments {cfg.demo?"are disabled while Demo mode is active.":cfg.payments?"are enabled in platform settings.":"are currently disabled."}</p></section>;
}
function Area({
  name,
  value = "",
  rows = 4,
}: {
  name: string;
  value?: string;
  rows?: number;
}) {
  return (
    <label>
      {name.replaceAll("_", " ")}
      <textarea name={name} rows={rows} defaultValue={value} />
    </label>
  );
}
function Select({
  name,
  values,
  value,
}: {
  name: string;
  values: readonly string[];
  value?: string;
}) {
  return (
    <label>
      {name}
      <select name={name} defaultValue={value}>
        {values.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Check({
  name,
  label,
  value,
  required = false,
}: {
  name: string;
  label?: string;
  value?: boolean;
  required?: boolean;
}) {
  return (
    <label>
      <input type="checkbox" defaultChecked={value} name={name} />
      {label || name.replaceAll("_", " ")}{required && <RequiredMark />}
    </label>
  );
}
function Form({
  tab,
  op,
  id = "",
  section = "",
  children,
  submit = "Save",
  error = "",
}: {
  tab: string;
  op: string;
  id?: string;
  section?: string;
  children: React.ReactNode;
  submit?: string;
  error?: string;
}) {
  return (
    <form action={change} className={`card stack ${op === "story" ? "editor-save-form" : ""}`} noValidate>
      <FormFeedback editor={op === "story"}>
      <input type="hidden" name="tab" value={tab} />
      <input type="hidden" name="id" value={id} />
      {section && <input type="hidden" name="section" value={section} />}
      <input type="hidden" name="op" value={op} />
      {children}
      {error && <strong role="alert" className="form-error">{error}</strong>}
      <SaveButton>{submit}</SaveButton>
      </FormFeedback>
    </form>
  );
}
async function Workspace({ tab, id, section = "", error = "", analyticsView = "Audience", analyticsRange = 30 }: { tab: string; id: string; section?: string; error?: string; analyticsView?: string; analyticsRange?: number }) {
  const { db, role, user, cfg } = await observedStaff();
  const renderedAt = new Date().getTime();
  const contributor = role === "contributor";
  if (tab === "Settings") {
    const sections = [
      ["Launch & access", "launch", Zap], ["AI engine", "ai", Sparkles], ["Publishing", "publishing", FileText],
      ["Membership", "membership", CreditCard], ["Advertising", "advertising", Megaphone], ["Features", "features", Grid2X2],
      ["Team", "team", Users], ["Appearance", "appearance", Palette], ["Security", "security", ShieldCheck],
    ] as const;
    const current = sections.some(([, key]) => key === section) ? section : "launch";
    const sectionTitle = sections.find(([, key]) => key === current)?.[0] || "Launch & access";
    const [teamProfilesResult, teamRolesResult, teamSubscriptionsResult, teamOrganizationMembersResult] = current === "team" ? await Promise.all([
      db.from("profiles").select("id,email,created_at").order("email").throwOnError(),
      db.from("user_roles").select("user_id,role").throwOnError(),
      db.from("subscriptions").select("user_id,plan,expires_at").throwOnError(),
      db.from("organization_members").select("user_id,organizations(unlimited,credits,expires_at)").throwOnError(),
    ]) : [null, null, null, null];
    const teamProfiles = teamProfilesResult?.data || [];
    const teamRoles = teamRolesResult?.data || [];
    const teamSubscriptions = teamSubscriptionsResult?.data || [];
    const teamOrganizationMembers = teamOrganizationMembersResult?.data || [];
    const auditRows = current === "security" ? await db.from("audit_logs").select("id,actor,action,subject,created_at").order("created_at",{ascending:false}).limit(100) : null;
    const [organizationsResult, organizationMembersResult, memberProfilesResult] = current === "membership" ? await Promise.all([
      db.from("organizations").select("id,name,credits,unlimited,expires_at").order("name").throwOnError(),
      db.from("organization_members").select("user_id,organization_id").throwOnError(),
      db.from("profiles").select("id,email").order("email").throwOnError(),
    ]) : [null, null, null];
    const organizations = organizationsResult?.data || [];
    const organizationMembers = organizationMembersResult?.data || [];
    const memberProfiles = memberProfilesResult?.data || [];
    const flag = (key: "funding" | "applications" | "pricing" | "index_articles" | "index_gaps" | "ai_enabled" | "fallback" | "articles_login" | "gaps_login" | "restrictions" | "payments", label: string, description: string) => <form action={change} className="settings-row"><input type="hidden" name="op" value="settings-flag"/><input type="hidden" name="tab" value="Settings"/><input type="hidden" name="section" value={current}/><input type="hidden" name="key" value={key}/><input type="hidden" name="value" value={String(!cfg[key])}/><div><strong>{label}</strong><p>{description}</p></div><button className={`settings-switch ${cfg[key] ? "on" : ""}`} role="switch" aria-checked={cfg[key]} aria-label={`${label}: ${cfg[key] ? "on" : "off"}`}><span/></button></form>;
    return <>
      <header className="studio-page-heading"><div><h2>Settings</h2><p>Manage your publication and editorial workspace.</p></div></header>
      <div className="studio-settings-layout">
        <nav className="studio-settings-card" aria-label="Settings sections">{sections.map(([label,key,Icon])=><Link key={key} href={`/studio?tab=Settings&section=${key}`} className={`studio-settings-item ${current===key?"active":""}`} aria-current={current===key?"page":undefined}><Icon size={18}/>{label}</Link>)}</nav>
        <section className="card studio-settings-panel"><div className="studio-settings-heading"><h2>{current === "launch" ? "Launch & access" : current === "ai" ? "AI engine" : current === "publishing" ? "Publishing defaults" : sectionTitle}</h2><p>{current === "launch" ? "Control how readers access your published content." : current === "ai" ? "Configure the existing AI provider model and processing behavior." : current === "publishing" ? "Set review and publication defaults for stories." : current === "membership" ? "Manage current membership plans and organization access." : current === "advertising" ? "Advertising availability and payment configuration." : current === "features" ? "Control feature visibility using existing platform settings." : current === "team" ? "Manage existing Studio accounts and roles." : current === "appearance" ? "Appearance controls for your editorial workspace." : "Security controls and recorded administrative activity."}</p></div>
          {current === "launch" && <div className="settings-section-body">
            <ModeSwitch enabled={cfg.demo} banner />
            <div className="settings-row"><div><strong>Article sign-in</strong><p>Controlled by launch mode and the article access setting.</p></div><span className="pill">{cfg.demo?"Not required":cfg.articles_login?"Required":"Not required"}</span></div>
            {flag("payments","Payments enabled","Payments are controlled by platform settings. No checkout provider is configured here.")}
            <div className="note warn"><AlertTriangle size={18}/> Demo mode always prevents charging. Confirm membership, payment provider and server-side access before inviting real users.</div>
          </div>}
          {current === "ai" && <div className="settings-section-body stack">
            <div className="note"><Sparkles size={18}/> The model and retry fields are stored in Supabase. Connection tests and daily budgets are not configured here; no API call is made from this screen.</div>
            <Form tab="Settings" section="ai" op="settings"><label className="settings-field"><span>Provider model</span><select name="model" defaultValue={cfg.model}><option value="@cf/openai/gpt-oss-120b">Cloudflare · GPT OSS 120B</option><option value="@cf/openai/gpt-oss-20b">Cloudflare · GPT OSS 20B</option><option value="openai/gpt-oss-120b">OpenAI compatible · GPT OSS 120B</option><option value="openai/gpt-oss-20b">OpenAI compatible · GPT OSS 20B</option></select></label><div className="settings-fields-grid"><Input label="Retry attempts" name="retries" type="number" value={cfg.retries}/><Input label="Timeout (seconds)" name="timeout_seconds" type="number" value={cfg.timeout_seconds}/></div><button className="btn accent">Save AI settings</button></Form>{flag("ai_enabled","AI processing enabled","Allow the worker to process queued research jobs.")}{flag("fallback","Fallback model enabled","Allow the configured fallback behavior when the primary provider fails.")}
            <div className="card settings-prompt"><div className="row between"><div><h3>ChatGPT extraction prompt</h3><p>Current application prompt · read only</p></div><Copy value={promptText}/></div><pre>{promptText}</pre></div>
            <Link className="btn" href={href("Analytics","AI operations")}>View AI operations <ArrowUpRight size={15}/></Link>
          </div>}
          {current === "publishing" && <div className="settings-section-body stack"><p className="note"><ShieldCheck size={18}/> Review checklist requirements are enforced by the publishing workflow.</p><Form tab="Settings" section="publishing" op="settings"><div className="settings-row"><div><strong>Editorial review required</strong><p>Publishing requires every review checklist item.</p></div><span className="pill green">Required</span></div><label className="settings-field"><span>Free-reader delay (days)</span><input name="delay_days" type="number" min="0" defaultValue={cfg.delay_days}/></label><label className="settings-field"><span>Timezone</span><select name="timezone" defaultValue={cfg.timezone}>{["Asia/Kolkata","UTC","America/New_York","Europe/London"].map(zone=><option key={zone}>{zone}</option>)}</select></label><button className="btn accent">Save publishing defaults</button></Form></div>}
          {current === "membership" && <div className="settings-section-body stack">
            {(await db.from("plans").select("*").order("monthly").throwOnError()).data?.map(plan=><div className="card stack" key={plan.id}><h3>W {plan.id}</h3>{plan.id==="Enterprise"?<p>Enterprise pricing and access are organization-specific.</p>:<Form tab="Settings" section="membership" op="plan" id={plan.id} submit={`Save W ${plan.id}`}><div className="settings-fields-grid"><Input label="Monthly price (₹)" name="monthly" type="number" value={plan.monthly ?? ""} required={plan.monthly !== null}/><Input label="Annual price (₹)" name="annual" type="number" value={plan.annual ?? ""} required={plan.annual !== null}/><Input label="Monthly gap credits" name="credits" type="number" value={plan.credits ?? ""} required={plan.credits !== null}/><Input label="Access hours" name="hours" type="number" value={plan.hours ?? ""} required={plan.hours !== null}/></div><label className="settings-checkbox"><input type="checkbox" name="library" defaultChecked={plan.library}/> Library access included</label></Form>}</div>)}
            <p className="note"><CreditCard size={18}/> Payment checkout is not connected. Plan edits update stored pricing and entitlements only.</p>
            <div className="card stack"><div><h3>Enterprise organizations</h3><p>Organization credits and membership assignments from the database.</p></div>
              {organizations.length?organizations.map(org=><div className="settings-row" key={org.id}><div><strong>{org.name}</strong><p>{org.unlimited?"Unlimited credits":`${org.credits??0} credits`} · expires {new Date(org.expires_at).toLocaleDateString()}</p><small>{organizationMembers.filter(m=>m.organization_id===org.id).map(m=>memberProfiles.find(p=>p.id===m.user_id)?.email||m.user_id).join(", ")||"No assigned members"}</small></div><Form tab="Settings" section="membership" op="assign" submit="Assign member"><input type="hidden" name="organization_id" value={org.id}/><select name="user_id" defaultValue="">{memberProfiles.map(p=><option key={p.id} value={p.id}>{p.email||p.id}</option>)}</select></Form></div>):<div className="empty"><h3>No organizations</h3><p>Create an enterprise organization to assign membership access.</p></div>}
              <Form tab="Settings" section="membership" op="organization" submit="Create organization"><Input name="name"/><div className="settings-fields-grid"><Input name="credits" type="number" value={0}/><Input name="expires_at" type="date"/></div><label className="settings-checkbox"><input name="unlimited" type="checkbox"/> Unlimited credits</label></Form>
            </div>
          </div>}
          {current === "advertising" && <div className="settings-section-body stack"><div className="note"><Megaphone size={18}/> No ad provider or campaign storage is configured. This screen does not connect external or paid services.</div><div className="settings-row"><div><strong>Advertising</strong><p>No campaigns are currently configured or served.</p></div><span className="pill">Unavailable</span></div><div className="settings-row"><div><strong>Payments</strong><p>{cfg.demo?"Disabled while demo mode is active.":"No checkout provider is configured."}</p></div><span className="pill">{cfg.payments?"Enabled in settings":"Disabled"}</span></div></div>}
          {current === "features" && <div className="settings-section-body">{flag("funding","Founder funding pages","Show funding information using the existing platform flag.")}{flag("applications","Founder applications","Allow founder application submissions.")}{flag("pricing","Pricing visibility","Show pricing information to readers.")}{flag("index_articles","Index articles","Allow article indexing where public access rules permit.")}{flag("index_gaps","Index market gaps","Allow market gap indexing where access rules permit.")}{flag("articles_login","Require article sign-in","Require reader sign-in for articles.")}{flag("gaps_login","Require gap sign-in","Require reader sign-in for market gaps.")}{flag("restrictions","Enforce access restrictions","Apply paid access delay and entitlement checks.")}</div>}
          {current === "team" && <div className="settings-section-body stack"><p className="note"><Users size={18}/> Invitations require an auth provider workflow; no invitation email is sent from this screen.</p>{teamProfiles.length ? teamProfiles.map(profile => {
            const roleName = teamRoles.find(x => x.user_id === profile.id)?.role || "reader";
            const subscription = teamSubscriptions.find(x => x.user_id === profile.id);
            const orgLink = teamOrganizationMembers.find(x => x.user_id === profile.id)?.organizations;
            const organization = Array.isArray(orgLink) ? orgLink[0] : orgLink;
            const organizationActive = Boolean(organization && Date.parse(organization.expires_at) > renderedAt && (organization.unlimited || organization.credits !== null));
            const subscriptionActive = Boolean(subscription && Date.parse(subscription.expires_at) > renderedAt);
            const currentPlan = organizationActive ? "Enterprise" : subscriptionActive && subscription ? subscription.plan : "Free";
            const expiryDate = subscriptionActive && subscription ? new Date(subscription.expires_at).toISOString().slice(0, 10) : new Date(renderedAt + 30 * 86400000).toISOString().slice(0, 10);
            const teamRow = <div className="settings-team-row"><span className="studio-user-avatar">{(profile.email || "U").slice(0, 1).toUpperCase()}</span><div><strong>{profile.email || "Account"}</strong><p>Joined {new Date(profile.created_at).toLocaleDateString()}</p></div>{profile.id === user.id ? <span className="pill green">Owner</span> : <><select name="role" defaultValue={roleName}><option>reader</option><option>contributor</option><option>editor</option><option>owner</option></select><button className="btn sm">Save role</button></>}</div>;
            return <div className="card stack" key={profile.id}>{profile.id === user.id ? teamRow : <Form tab="Users & roles" section="team" op="role"><input type="hidden" name="user_id" value={profile.id}/>{teamRow}</Form>}<div className="settings-team-membership"><div><strong>Membership · {currentPlan}</strong><p>{organizationActive ? "Enterprise access is managed through organization assignments." : subscriptionActive && subscription ? `Current plan expires ${new Date(subscription.expires_at).toLocaleDateString()}` : "Free plan · no active subscription"}</p></div>{organizationActive ? <Link className="btn sm" href="/studio?tab=Settings&section=membership">Manage organization</Link> : <Form tab="Settings" section="team" op="subscription" submit="Save membership"><input type="hidden" name="user_id" value={profile.id}/><label className="settings-field"><span>Membership plan</span><select name="plan" defaultValue={currentPlan}><option value="Free">Free</option><option value="Plus">Plus</option><option value="Pro">Pro</option><option value="Elite">Elite</option></select></label><label className="settings-field"><span>Access expires</span><input type="date" name="expires_at" defaultValue={expiryDate}/></label><p className="note">Saving Free removes the active subscription. A paid plan takes effect immediately. Enterprise access is assigned in Membership settings.</p></Form>}</div></div>;
          }) : <div className="empty"><h3>No team profiles found</h3><p>Signed-in user profiles will appear here.</p></div>}</div>}
          {current === "appearance" && <div className="settings-section-body stack"><div className="note"><Palette size={18}/> Choose a theme for your Studio workspace. The top bar theme button remains available on every screen.</div><AppearanceControls/><div className="settings-theme-samples"><div><Sun size={18}/> Light theme</div><div><Moon size={18}/> Dark theme</div></div><p>Workspace display name and custom brand colors are not stored as Studio settings in the current database.</p></div>}
          {current === "security" && <div className="settings-section-body stack"><div className="note"><ShieldCheck size={18}/> Administrative actions are recorded when the audit log is available. Retention policy is managed by database operations.</div>{auditRows?.error?<div className="empty"><h3>Audit log unavailable</h3><p>{auditRows.error.message}</p></div>:auditRows?.data?.length?auditRows.data.map(log=><div className="listrow" key={log.id}><strong>{log.action}</strong><span className="grow">{log.subject}</span><time>{new Date(log.created_at).toLocaleString()}</time></div>):<div className="empty"><h3>No recorded activity yet</h3><p>Recorded administrative changes will appear here.</p></div>}</div>}
        </section>
      </div>
    </>;
  }
  if (tab === "Content Engine" || tab === "Create with AI")
    return (
      <>
        {role === "owner" && <LaunchBanner enabled={cfg.demo} />}
        <EngineHero />
        <ContentEngineForm models={[cfg.model || "@cf/openai/gpt-oss-120b"]} prompt={promptText} />
      </>
    );
  if (tab === "Generation queue") {
    const jobs=(await db.from("generation_jobs").select("*,stories(id,title,kind,status),notifications(message)").order("created_at",{ascending:false}).limit(100).throwOnError()).data||[];
    return <QueuePage jobs={jobs}/>;
  }
  if (["Companies","Company assets","Sources"].includes(tab)) {
    const [companies,sources,stories]=await Promise.all([db.from("companies").select("domain,name,category,description,company_assets(filename,path)").order("name").throwOnError(),db.from("sources").select("id,title,url,notes,evidence").order("title").throwOnError(),db.from("stories").select("domains").throwOnError()]);
    const domainCounts=new Map<string,number>();
    for (const story of stories.data||[]) for (const domain of story.domains||[]) domainCounts.set(domain,(domainCounts.get(domain)||0)+1);
    const companyRows=await Promise.all((companies.data||[]).map(async company=>{ const asset=Array.isArray(company.company_assets)?company.company_assets[0]:company.company_assets; return { ...company, logoUrl: await signed("logos",asset?.path), storyCount: domainCounts.get(company.domain)||0 }; }));
    return <LibraryScreen companies={companyRows} sources={sources.data||[]} selectedDomain={tab==="Company assets"?id:""}/>;
  }
  if (tab === "Generation queue") {
    const jobs = (await db.from("generation_jobs").select("*,generation_job_events(event,created_at),stories(id,title,kind,status),notifications(message)").order("created_at",{ascending:false}).limit(100).throwOnError()).data;
    const assets = (await db.from("company_assets").select("domain")).data;
    const activeIds = jobs
      .filter((job) => ["queued", "working"].includes(job.state))
      .map((job) => job.id);
    const activeInputs = activeIds.length
      ? (await db.from("research_inputs").select("id,raw").in("id", activeIds).throwOnError()).data
      : [];
    const titleFromRaw = (raw?: string) => {
      if (!raw) return "";
      const lines = raw.split(/\r?\n/);
      const inlineTitle = lines.find((line) => /^#{1,6}\s*title\s*[:：]\s*.+$/i.test(line.trim()));
      if (inlineTitle) return inlineTitle.trim().replace(/^#{1,6}\s*title\s*[:：]\s*/i, "");
      const titleHeading = lines.findIndex((line) => /^#{1,6}\s*title\s*$/i.test(line.trim()));
      if (titleHeading >= 0) {
        const value = lines.slice(titleHeading + 1).find((line) => line.trim());
        if (value) return value.trim().replace(/^#{1,6}\s*/, "");
      }
      return "";
    };
    const inputById = new Map((activeInputs || []).map((input) => [input.id, input.raw]));
    const queueJobs: QueueJob[] = jobs.map((j) => {
      const stories = (j.stories || []).map((s: { id: string; title: string; kind: string; status: string }) => ({
        id: s.id,
        title: s.title,
        kind: s.kind,
        status: s.status,
      }));
      const primaryStory = stories.find((story: { kind: string }) => story.kind !== "Gap") || stories[0];
      const companies = (j.output?.companies || []).map((company: { domain: string }) => ({
        domain: company.domain,
        filename: filename(company.domain),
        found: !!assets?.some((asset) => asset.domain === company.domain),
      }));
      const title =
        primaryStory?.title ||
        j.output?.story?.title ||
        j.output?.gaps?.[0]?.title ||
        j.output?.title ||
        titleFromRaw(inputById.get(j.id)) ||
        "Research submission";
      const kind =
        primaryStory?.kind ||
        j.output?.story?.kind ||
        (j.output?.gaps?.length ? "Gap" : "Comparison");
      return {
        id: j.id,
        title,
        kind,
        state: j.state,
        stage: j.stage,
        error: j.error,
        notification: j.notifications?.message,
        generation: j.output?.generation || null,
        hasStory: !!j.output?.story || stories.some((story: { kind: string }) => story.kind !== "Gap"),
        gapCount: stories.filter((story: { kind: string }) => story.kind === "Gap").length || j.output?.gaps?.length || 0,
        stories,
        hasPublicStories: stories.some((story: { status?: string }) => ["published", "scheduled"].includes(story.status || "")),
        companies,
        uploadForms: companies
          .filter((company: { found: boolean }) => !company.found)
          .map((company: { domain: string; filename: string }) => (
            <AssetUpload
              key={`${j.id}-${company.domain}`}
              domain={company.domain}
              filename={company.filename}
              returnTab="Generation queue"
              returnId={j.id}
            />
          )),
        retryForm: j.state === "failed" ? (
          <Form tab={tab} op="retry" id={j.id} submit="Retry processing">
            Retry from the saved checkpoint.
          </Form>
        ) : null,
      };
    });
    return (
      <>
        {queueJobs.some((job) => ["queued", "working"].includes(job.state)) && <Refresh />}
        <GenerationQueue jobs={queueJobs} demo={cfg.demo} selectedId={id} />
      </>
    );
  }
  if (tab === "Companies" || tab === "Company assets") {
    const { data } = await db
      .from("companies")
      .select("*,company_assets(*)")
      .order("name")
      .throwOnError();
    const c = data.find((x) => x.domain === id);
    return (
      <>
        {tab === "Companies" ? (
          <Form tab={tab} op="company">
            <Input name="name" value={c?.name} />
            <Input name="domain" value={id} />
            <Input name="category" value={c?.category} />
            <Area name="description" value={c?.description} />
            <Check name="visible" value={c?.visible} />
          </Form>
        ) : (
          c && <AssetUpload domain={id} filename={filename(id)} />
        )}
        {data.map(async (x) => {
          const src = await signed("logos", x.company_assets?.path);
          return (
            <Link key={x.domain} className="card row" href={href(tab, x.domain)}>
              {x.company_assets && <img width="48" alt={x.name} src={src} />}
              <b>{x.name}</b>
              {filename(x.domain)} ·{" "}
              {x.company_assets ? "Found in database" : "Upload SVG"}
            </Link>
          );
        })}
      </>
    );
  }
  if (tab === "Membership & access") {
    const plans = (await db.from("plans").select("*")).data;
    return (
      <>
        {plans
          ?.filter((p) => p.id !== "Enterprise")
          .map((p) => (
            <Form key={p.id} tab={tab} id={p.id} op="plan">
              <h2>W {p.id}</h2>
              {["monthly", "annual", "credits", "hours"].map(
                (k) =>
                  p[k] != null && (
                    <Input key={k} name={k} value={p[k]} type="number" />
                  ),
              )}
              <Check name="library" value={p.library} />
            </Form>
          ))}
        <Form tab={tab} op="organization" submit="Create organization">
          <Input name="name" />
          <Input name="credits" type="number" />
          <Check name="unlimited" />
          <Input name="expires_at" type="datetime-local" />
        </Form>
        {(await db.from("organizations").select("*")).data?.map((x) => (
          <p key={x.id}>
            {x.name} · {x.id}
          </p>
        ))}
        <Form tab={tab} op="assign" submit="Assign member">
          <Input name="user_id" />
          <Input name="organization_id" />
        </Form>
      </>
    );
  }
  if (tab === "Users & roles" || tab === "Contributors") {
    const roles = (await db.from("user_roles").select("*")).data;
    return (await db.from("profiles").select("*")).data?.map((p) => {
      const r = roles?.find((x) => x.user_id === p.id)?.role || "reader";
      return (
        (tab !== "Contributors" || r === "contributor") && (
          <Form tab={tab} key={p.id} op="role">
            <b>
              {p.email} · {p.id}
            </b>
            <input type="hidden" name="user_id" value={p.id} />
            <Select
              name="role"
              values={["reader", "contributor", "editor", "owner"]}
              value={r}
            />
          </Form>
        )
      );
    });
  }
  if (tab === "Founder applications")
    return (
      (await db
        .from("founder_applications")
        .select("*")
        .order("created_at", { ascending: false })
        .throwOnError()).data?.map((a) => (
      <Form key={a.id} id={a.id} tab={tab} op="founder">
        <pre>{JSON.stringify(a.payload, null, 2)}</pre>
        <Select name="status" values={statuses} value={a.status} />
        <Area name="message" />
      </Form>
    )) || <p className="card">No founder applications yet.</p>);
  if (tab === "Sources")
    return (
      <>
        <Form tab={tab} op="source">
          <Input name="title" />
          <Input name="url" type="url" />
          <Area name="notes" />
          <label>
            Private PDF evidence
            <input name="file" type="file" accept=".pdf" />
          </label>
        </Form>
        {(await db.from("sources").select("*")).data?.map(async (x) => {
          const url = await signed("evidence", x.evidence);
          return (
            <div className="card" key={x.id}>
              <a href={x.url}>{x.title} ↗</a>
              <p>{x.notes}</p>
              {x.evidence && (
                <a className="blue" href={url}>
                  Download evidence
                </a>
              )}
            </div>
          );
        })}
      </>
    );
  if (tab === "Newsletter")
    return (
      <>
        <Form tab={tab} op="newsletter" submit="Save edition">
          <Input name="subject" />
          <Area name="body" rows={12} />
        </Form>
        {(await db.from("newsletter").select("*")).data?.map((x) => (
          <details className="card" key={x.id}>
            <summary>{x.subject}</summary>
            <pre>{x.body}</pre>
            <Copy value={x.body} />
          </details>
        ))}
      </>
    );
  if (tab === "Feedback")
    return (
      (await db
        .from("feedback")
        .select("*")
        .order("created_at", { ascending: false })
        .throwOnError()).data?.map((x) => (
      <p className="card" key={x.id}>
        {x.created_at} · {x.message}
      </p>
    )) || <p className="card">No feedback yet.</p>);
  if (tab === "Inbox")
    {
      const [apps,feedback,contributors]=await Promise.all([
        db.from("founder_applications").select("id,status,created_at,payload").order("created_at",{ascending:false}).limit(100).throwOnError(),
        db.from("feedback").select("id,message,created_at,user_id").order("created_at",{ascending:false}).limit(100).throwOnError(),
        db.from("stories").select("id,title,status,updated_at,author").eq("status","review").order("updated_at",{ascending:false}).limit(100).throwOnError(),
      ]);
      return <InboxScreen applications={apps.data||[]} feedback={feedback.data||[]} submissions={contributors.data||[]} />;
    }
  if (tab === "Security") {
    const logs=(await db.from("audit_logs").select("id,actor,action,subject,created_at").order("created_at",{ascending:false}).limit(100).throwOnError()).data||[];
    return <section className="card stack"><h2>Security & audit log</h2><p>Latest recorded administrative and content changes.</p>{logs.length?logs.map(log=><div className="listrow" key={log.id}><strong>{log.action}</strong><span className="grow">{log.subject}</span><time>{new Date(log.created_at).toLocaleString()}</time></div>):<div className="empty"><h3>No audit activity recorded</h3><p>New administrative actions will be listed here.</p></div>}</section>;
  }
  if (tab === "Analytics") {
    const analyticsParams = await context();
    const range = analyticsRange;
    const fromDate = new Date(); fromDate.setDate(fromDate.getDate()-(range-1)); fromDate.setHours(0,0,0,0);
    const [{data:eventRows,error:eventError},{data:jobRows,error:jobError},{data:stories,error:storyError},premium,feedback] = await Promise.all([
      db.from("analytics_events").select("event,visitor,category,subject,created_at").gte("created_at",fromDate.toISOString()).order("created_at",{ascending:true}).limit(10000),
      db.from("generation_jobs").select("id,state,created_at,stage,error").gte("created_at",fromDate.toISOString()).order("created_at",{ascending:true}).limit(5000),
      db.from("stories").select("id,title,kind,status,updated_at").order("updated_at",{ascending:false}).limit(1000),
      db.from("premium_interest").select("user_id",{count:"exact",head:true}),
      db.from("feedback").select("id",{count:"exact",head:true}),
    ]);
    const view = ["Audience","Content","Market gaps","Revenue","AI operations"].includes(analyticsView) ? analyticsView : "Audience";
    const events = eventRows || [];
    const jobs = jobRows || [];
    const storiesList = stories || [];
    const groupLabel = (date: Date) => new Intl.DateTimeFormat("en-CA",{timeZone:analyticsParams.cfg.timezone||"UTC",month:range===7?undefined:"short",day:"numeric"}).format(date);
    const chartEvent = (event:string) => view === "Content" ? /article.*(read|view)|(?:read|view).*(article|story)|story_view/i.test(event) : view === "Market gaps" ? /unlock/i.test(event) : true;
    const points = Array.from({length:7},(_,index)=>{const start=new Date(fromDate);start.setDate(start.getDate()+Math.floor(index*range/7));const end=new Date(fromDate);end.setDate(fromDate.getDate()+Math.floor((index+1)*range/7));const eventCount=events.filter(x=>{const d=new Date(x.created_at);return chartEvent(x.event)&&d>=start&&(index===6?d<=new Date():d<end)}).length;const jobCount=jobs.filter(x=>{const d=new Date(x.created_at);return d>=start&&(index===6?d<=new Date():d<end)}).length;return {label:groupLabel(start),events:eventCount,jobs:jobCount};});
    const chartHasData = view === "AI operations" ? jobs.length > 0 : points.some(point=>point.events > 0);
    const uniqueReaders=new Set(events.map(x=>x.visitor).filter(Boolean)).size;
    const reads=events.filter(x=>/article.*(read|view)|(?:read|view).*(article|story)|story_view/i.test(x.event)).length;
    const returning=events.filter(x=>/return/i.test(x.event)).length;
    const unlocks=events.filter(x=>/unlock/i.test(x.event)).length;
    const categoryCounts=new Map<string,number>();for(const e of events){if(e.category)categoryCounts.set(e.category,(categoryCounts.get(e.category)||0)+1)}
    const topContent=new Map<string,number>();for(const e of events){if(e.subject&&storiesList.some(s=>s.id===e.subject))topContent.set(e.subject,(topContent.get(e.subject)||0)+1)}
    const topStories=[...topContent].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([storyId,count])=>({story:storiesList.find(s=>s.id===storyId)!,count}));
    const counts=(values:Array<[string,number|string,string]>)=>values.map(([label,value,detail])=><div className="card analytics-metric" key={label}><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>);
    const metricCards = view==="Audience" ? counts([["Visitors",eventError?"—":uniqueReaders,"Distinct recorded visitor IDs"],["Article reads",eventError?"—":reads,"Recorded article and story read events"],["Reading time","—","Reading duration is not recorded"],["Returning readers",eventError?"—":returning,"Recorded returning-reader events"]])
      : view==="Content" ? counts([["Published",storyError?"—":storiesList.filter(s=>s.status==="published").length,storyError?"Story records unavailable":"Current story records"],["Drafts",storyError?"—":storiesList.filter(s=>s.status==="draft").length,"Current story records"],["Article reads",eventError?"—":reads,"Recorded read events only"],["Completion","—","Reading completion is not recorded"]])
      : view==="Market gaps" ? counts([["Gap records",storyError?"—":storiesList.filter(s=>s.kind==="Gap").length,"Current market gap stories"],["Unlock events",eventError?"—":unlocks,"Recorded unlock events"],["Credits used","—","Credit consumption is not available in analytics"],["Premium interest",premium.error?"—":premium.count||0,"Recorded interest rows"]])
      : view==="Revenue" ? counts([["Ad revenue","—","No advertising revenue records"],["Impressions","—","No ad impression tracking"],["Ad clicks","—","No ad click tracking"],["Plan revenue","—","No payment ledger available"]])
      : counts([["Jobs",jobError?"—":jobs.length,jobError?"Queue records unavailable":"Created in selected period"],["Ready for review",jobError?"—":jobs.filter(j=>j.state==="review").length,"Current recorded job state"],["Retries","—","Retry telemetry is not stored"],["Cost","—","Provider cost telemetry is not stored"]]);
    const viewTabs=["Audience","Content","Market gaps","Revenue","AI operations"];
    const categories=[...categoryCounts].sort((a,b)=>b[1]-a[1]);
    const jobsByState=[...new Set(jobs.map(j=>j.state))].map(state=>[state,jobs.filter(j=>j.state===state).length] as const);
    return <div className="analytics-screen"><div className="card compact"><nav className="analytics-tabs">{viewTabs.map(name=><Link key={name} href={`/studio?tab=Analytics&view=${encodeURIComponent(name)}&range=${range}`} className={name===view?"active":""}>{name}</Link>)}</nav></div>
      <div className="analytics-toolbar"><p>Recorded data · {range} days · {analyticsParams.cfg.timezone||"UTC"}</p><div className="row analytics-range">{[7,30,90].map(days=><Link key={days} className={`btn sm ${range===days?"primary":""}`} href={`/studio?tab=Analytics&view=${encodeURIComponent(view)}&range=${days}`}>{days} days</Link>)}</div></div>
      {eventError&&<div className="note warn"><AlertTriangle size={18}/> Reader event data is unavailable: {eventError.message}</div>}
      {view==="Revenue"&&<div className="note"><AlertTriangle size={18}/> Revenue and advertising examples in the HTML prototype are fictional. No revenue or ad events are stored, so this view shows unavailable values.</div>}
      <div className="analytics-metrics">{metricCards}</div>
      <div className="analytics-grid"><section className="card analytics-chart-card"><div className="row between"><div><h2>{view==="Audience"?"Reader traffic":view==="Content"?"Article reads":view==="Market gaps"?"Gap unlock events":view==="Revenue"?"Revenue activity":"AI job activity"}</h2><p>Recorded activity · {range} days</p></div></div>{view==="Revenue"?<div className="analytics-empty"><h3>No revenue data</h3><p>A payment ledger and ad event tracking are required before a graph can be shown.</p></div>:!chartHasData?<div className="analytics-empty"><h3>No activity recorded in this period</h3><p>The graph will fill from stored events as readers and jobs use the site.</p></div>:<AnalyticsChart points={points.map(p=>({label:p.label,value:view==="AI operations"?p.jobs:p.events}))}/>}</section>
      <section className="card analytics-side-card"><h2>{view==="AI operations"?"Job status":view==="Revenue"?"Ad placement performance":"Popular categories"}</h2>{view==="AI operations"?(jobError?<p className="analytics-empty">Queue data is unavailable.</p>:jobsByState.length?jobsByState.map(([state,count])=><div className="analytics-bar-row" key={state}><span>{state}</span><div className="analytics-bar-track"><i style={{width:`${Math.max(4,count/Math.max(1,...jobsByState.map(x=>x[1]))*100)}%`}}/></div><strong>{count}</strong></div>):<div className="analytics-empty">No generation jobs recorded.</div>):view==="Revenue"?<div className="analytics-empty">Ad placements are not configured.</div>:categories.length?categories.map(([name,count])=><div className="analytics-bar-row" key={name}><span>{name}</span><div className="analytics-bar-track"><i style={{width:`${Math.max(4,count/Math.max(1,...categories.map(x=>x[1]))*100)}%`}}/></div><strong>{count}</strong></div>):<div className="analytics-empty">No category values are recorded for these events.</div>}</section></div>
      <div className="analytics-grid analytics-lower"><section className="card"><h2>Top content</h2>{topStories.length?topStories.map(({story,count})=><Link key={story.id} className="listrow" href={href("Editor",story.id)}><strong className="grow">{story.title}</strong><span>{count} recorded events</span><span className="pill">{story.status}</span></Link>):<div className="analytics-empty"><h3>No linked content events</h3><p>Events with a story ID will be listed here.</p></div>}</section><section className="card"><h2>Reader devices</h2><div className="analytics-empty"><h3>Device data is not collected</h3><p>No device breakdown is recorded, so this chart is unavailable.</p></div></section></div>
      <p className="analytics-note">Metrics use stored analytics events, stories and generation jobs. Unique visitors use distinct visitor IDs. Reading time, completion, devices, ad revenue and provider costs are not recorded.</p></div>;
  }
  const showTrash = tab === "Trash";
  const storiesQuery = () => {
    let query = db.from("stories").select("*,story_gap_links!story_gap_links_story_fkey(gap)").order("updated_at", { ascending: false });
    if (contributor) query = query.eq("author", user.id);
    return query;
  };
  let lifecycleAvailable = true;
  let rows: any[] = [];
  if (showTrash) {
    const result = await storiesQuery().not("deleted_at", "is", null);
    if (result.error && (result.error.message.includes("deleted_at") || result.error.code === "42703")) {
      lifecycleAvailable = false;
    } else if (result.error) throw result.error;
    else rows = result.data || [];
  } else {
    const result = await storiesQuery().is("deleted_at", null);
    if (result.error && (result.error.message.includes("deleted_at") || result.error.code === "42703")) {
      lifecycleAvailable = false;
      rows = (await storiesQuery().throwOnError()).data || [];
    } else if (result.error) throw result.error;
    else rows = result.data || [];
  }
  if (tab === "Editor") {
    let s = null as (typeof rows)[number] | null;
    let editorError = "";
    const editorId = resolveStudioEditorId(id);
    if (editorId.mode === "invalid") {
      editorError = "This story link is invalid. Return to Content and open the story again.";
    } else if (editorId.mode === "edit") {
      try {
        const found = rows.find((x) => x.id === editorId.id);
        if (found) s = found;
        else {
          const lookup = db.from("stories").select("*,story_gap_links!story_gap_links_story_fkey(gap)").eq("id", editorId.id);
          const result = lifecycleAvailable ? await lookup.is("deleted_at", null).maybeSingle() : await lookup.maybeSingle();
          if (result.error) throw result.error;
          s = result.data;
        }
        if (!s) editorError = "This story no longer exists or is not available. Return to Content to choose another story.";
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? String(error.code) : "unknown";
        console.error("[studio-editor] story load failed", { code });
        editorError = "The story could not be loaded. Please retry or return to Content.";
      }
    }
    let data = null as Awaited<ReturnType<typeof body>>;
    if (s) {
      try {
        data = await body(s.id, true);
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? String(error.code) : "unknown";
        console.error("[studio-editor] story content load failed", { code });
        editorError = "The story details loaded, but its content could not be read. Please retry or return to Content.";
      }
    }
    if (editorError) return <EditorShell id="" title="Story unavailable" slug="" kind="Article" status="Error" versions={0}><div className="card stack" role="alert"><h2>Could not open this story</h2><p>{editorError}</p><div className="row"><Link className="btn" href={href("Content")}>Return to content</Link>{editorId.mode === "edit" && <Link className="btn" href={href("Editor", editorId.id)}>Retry</Link>}</div></div></EditorShell>;
    const versionQuery = s ? await db.from("story_versions").select("id,version_number,reason,created_at,snapshot").eq("story",s.id).order("version_number",{ascending:false}) : null;
    const versionRows = versionQuery?.error ? [] : versionQuery?.data || [];
    const logos = await db
      .from("companies")
      .select("domain,name,category,description,company_assets(filename,path)")
      .in("domain", s?.domains?.length ? s.domains : ["invalid"]);
    return (
      <EditorShell id={s?.id || ""} title={s?.title || "New story"} slug={s?.slug || ""} kind={s?.kind || "Article"} status={s?.status || "Draft"} versions={versionRows.length}>
      <div id="editor-panel-Story" className="editor-section-panel">
        {logos.data?.map(async (c) => {
          const a = c.company_assets as unknown as {
            path: string;
            filename: string;
          } | null;
          const url = await signed("logos", a?.path);
          return (
            <div className="row" key={c.domain}>
              {url && <img width={54} src={url} alt={c.domain} />}
              <Link href={href("Company assets", c.domain)}>
                {filename(c.domain)} · {a ? "Found in database" : "Missing SVG"}
              </Link>
            </div>
          );
        })}
        {s && data && (
          <details className="card">
            <summary>Preview with the public article renderer</summary>
            {data.post ? <PostPage story={s} post={data.post} /> : <ArticleV2 story={s} body={data} companies={logos.data || []} />}
          </details>
        )}
        <Form tab={tab} op="story" id={id} error={error} submit={s?.status === "published" ? "Save draft changes" : "Save changes"}>
          <Select name="kind" values={s ? [s.kind] : kinds} value={s?.kind || "Comparison"} />
          {[
            "title",
            "slug",
            "category",
            "summary",
            "seo_title",
            "seo_description",
          ].map((k) => (
            <Input
              key={k}
              name={k}
              value={s?.[k]}
              required={!k.startsWith("seo")}
            />
          ))}
          <Input name="tags" value={s?.tags?.join(", ")} required={false} />
          <Input
            name="domains"
            value={s?.domains?.join(", ")}
            required={false}
          />
          <p>
            Comma-separated company domains. Add companies before linking. Logos
            form the automatic cover.
          </p>
          <label>
            Custom cover
            <input
              type="file"
              name="file"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
          <Check name="clear" label="Use automatic cover" />
          <Check name="featured" value={s?.featured} />
          {data?.post ? <p className="note">This post was designed with Claude Code. Edit its details here. To change the article body, sources or drawings, ask Claude Code.</p> : <Fields initial={data} />}
          {s?.kind !== "Gap" && !data?.post && <Area name="article_v2" rows={22} value={data?.article_v2 ? JSON.stringify(data.article_v2, null, 2) : ""} />}
          <Area name="notes" value={s?.notes} />
          {s?.kind !== "Gap" && (
            <fieldset>
              <legend>Related market gaps</legend>
              {rows
                .filter((x) => x.kind === "Gap")
                .map((x) => (
                  <label key={x.id}>
                    <input
                      type="checkbox"
                      value={x.id}
                      name="gaps"
                      defaultChecked={s?.story_gap_links.some(
                        (l: { gap: string }) => l.gap === x.id,
                      )}
                    />
                    {x.title}
                  </label>
                ))}
            </fieldset>
          )}
          {checks.map((x, i) => (
            <Check key={x} name={"check" + i} label={x} required />
          ))}
          {s?.status === "published" && <Check name="publish_update" label="Publish these edits to the live article now" />}
          <Select
            name="status"
            values={
              contributor
                ? ["draft", "review"]
                : ["draft", "review", "scheduled", "published", "archived"]
            }
            value={s?.status || "draft"}
          />
          <Input
            name="published_at"
            type="datetime-local"
            required={false}
            value={s?.published_at?.slice(0, 16)}
          />
          <p>Saving edits to a published article keeps them as a draft. Select the explicit live update checkbox to publish changes; all review checks and company logos are required. Scheduled dates are entered in your configured timezone.</p>
        </Form>
      </div>
      <div id="editor-panel-Comparison" className="card editor-section-panel"><h2>Comparison table</h2><p>Comparison data is stored as structured rows and rendered in the public article preview.</p>{data?.matrix?.length ? <pre>{JSON.stringify(data.matrix,null,2)}</pre> : <p className="empty">No comparison matrix for this story.</p>}</div>
      <div id="editor-panel-Gaps" className="card editor-section-panel"><h2>Linked market gaps</h2>{s?.kind==="Gap"?<p>This story is itself a market gap. Manage related gaps from the comparison story editor.</p>:s?.story_gap_links?.length?<div className="stack">{s.story_gap_links.map((link:{gap:string},index:number)=><p className="listrow" key={`${link.gap}-${index}`}>Linked market gap record · {link.gap}</p>)}</div>:<p>No market gaps are linked to this story. Select gap links in Story details to associate records.</p>}</div>
      <div id="editor-panel-Sources" className="card editor-section-panel"><h2>Sources & evidence</h2>{data?.refs?.length ? data.refs.map((ref,index)=><div className="listrow" key={index}><strong>{index+1}. {ref.title}</strong><a href={ref.url} target="_blank" rel="noreferrer">Open source</a></div>) : <p>No references attached.</p>}<p>To edit citations, update references in the story editing form.</p></div>
      <div id="editor-panel-SEO" className="card editor-section-panel"><h2>SEO & metadata</h2><p>Slug, tags, summary, category and cover fields are in the story details form above.</p></div>
      <div id="editor-panel-Review" className="card editor-section-panel"><h2>Review checklist</h2><p>Complete all checklist items before scheduling or publishing. Company logos must be present.</p><ul>{checks.map(item=><li key={item}>{item}</li>)}</ul></div>
      <div id="editor-panel-Versions" className="card editor-section-panel"><div className="row between"><div><h2>Version history</h2><p>Snapshots preserved for this story.</p></div>{id&&versionQuery&&!versionQuery.error&&<Form tab="Editor" op="story-lifecycle" id={id}><input type="hidden" name="lifecycle" value="version"/><input type="hidden" name="reason" value="Manual save from editor"/>Save version</Form>}</div>{versionQuery?.error?<div className="note warn"><AlertTriangle size={18}/> Version history requires the Studio lifecycle migration.</div>:versionRows.length?versionRows.map((version)=><details className="version-history-item" key={version.id}><summary>Version {version.version_number} · {version.reason} · {new Date(version.created_at).toLocaleString()}</summary><pre>{JSON.stringify(version.snapshot,null,2)}</pre></details>):<div className="empty"><h3>No saved versions</h3><p>Save a version before making a major edit to preserve a snapshot.</p></div>}</div>
      </EditorShell>
    );
  }
  if (tab === "Calendar") {
    const scheduled = (await db.from("stories").select("id,title,kind,status,published_at").eq("status","scheduled").order("published_at").throwOnError()).data || [];
    return <section className="card calendar-panel"><div className="row between"><div><h2>Editorial calendar</h2><p>Scheduled publication dates, shown in {cfg.timezone || "UTC"}.</p></div><Link className="btn" href={href("Content")}>Manage stories</Link></div>{scheduled.length?<div className="calendar-list">{scheduled.map(x=><Link key={x.id} href={href("Editor",x.id)}><time>{x.published_at?new Intl.DateTimeFormat("en",{dateStyle:"medium",timeStyle:"short",timeZone:cfg.timezone||"UTC"}).format(new Date(x.published_at)):"Date pending"}</time><strong>{x.title}</strong><span>{x.kind}</span><span className="pill blue">Scheduled</span></Link>)}</div>:<div className="empty"><h3>No scheduled stories</h3><p>Stories scheduled for publication will appear here.</p></div>}</section>;
  }
  if (tab === "Membership & access") {
    const plans=(await db.from("plans").select("*").order("monthly").throwOnError()).data||[];
    return <section className="card stack"><h2>Membership & access</h2><div className="tablewrap"><table><thead><tr><th>Plan</th><th>Monthly</th><th>Annual</th><th>Monthly gap credits</th><th>Access hours</th><th>Library</th></tr></thead><tbody>{plans.map(p=><tr key={p.id}><td>{p.id}</td><td>{p.monthly==null?"Custom":`₹${p.monthly}`}</td><td>{p.annual==null?"Custom":`₹${p.annual}`}</td><td>{p.credits??"Custom"}</td><td>{p.hours??"Entitlement"}</td><td>{p.library?"Included":"No"}</td></tr>)}</tbody></table></div></section>;
  }
  if (tab === "Users & roles" || tab === "Contributors") {
    const profiles=(await db.from("profiles").select("id,email,created_at").order("email").throwOnError()).data||[];const roles=(await db.from("user_roles").select("user_id,role").throwOnError()).data||[];
    return <section className="card stack"><h2>Team & roles</h2>{profiles.map(p=>{const role=roles.find(x=>x.user_id===p.id)?.role||"reader";return <Form key={p.id} tab="Users & roles" op="role"><input type="hidden" name="user_id" value={p.id}/><div className="row between"><strong>{p.email||"Account"}</strong><span>{role}</span></div><Select name="role" values={["reader","contributor","editor","owner"]} value={role}/></Form>})}</section>;
  }
  if (["Membership & access","Advertising"].includes(tab)) {
    if(tab==="Advertising") return <section className="card stack"><h2>Advertising controls</h2><p>The platform has no advertising campaigns or ad-provider integration configured.</p><div className="empty"><h3>No campaigns configured</h3><p>No advertisements are served and no paid provider is enabled.</p></div></section>;
    const plans=(await db.from("plans").select("*").order("monthly").throwOnError()).data||[];
    return <section className="card stack"><h2>Membership & access</h2><p>Current plan values from the membership database.</p><div className="tablewrap"><table><thead><tr><th>Plan</th><th>Monthly</th><th>Annual</th><th>Credits / month</th><th>Access hours</th><th>Library</th></tr></thead><tbody>{plans.map(p=><tr key={p.id}><td>{p.id}</td><td>{p.monthly==null?"Custom":`₹${p.monthly}`}</td><td>{p.annual==null?"Custom":`₹${p.annual}`}</td><td>{p.credits??"Custom"}</td><td>{p.hours??"Entitlement"}</td><td>{p.library?"Included":"No"}</td></tr>)}</tbody></table></div><p>Plan mutation forms and organization assignment remain available through the existing management route.</p></section>;
  }
  if (["Users & roles","Contributors"].includes(tab)) {
    const profiles=(await db.from("profiles").select("id,email,created_at").order("email").throwOnError()).data||[];
    const roles=(await db.from("user_roles").select("user_id,role").throwOnError()).data||[];
    return <section className="card stack"><h2>Team & roles</h2><p>Role changes are restricted to owners.</p>{profiles.map(p=>{const role=roles.find(x=>x.user_id===p.id)?.role||"reader";return <Form key={p.id} tab="Users & roles" op="role"><input type="hidden" name="user_id" value={p.id}/><div className="row between"><strong>{p.email||"Account"}</strong><span>{role}</span></div><Select name="role" values={["reader","contributor","editor","owner"]} value={role}/></Form>})}</section>;
  }
  if (tab === "Overview" || tab === "Dashboard") {
    const since = new Date(); since.setDate(since.getDate()-6); since.setHours(0,0,0,0);
    const [jobs,apps,feedback,readerEvents]=await Promise.all([
      db.from("generation_jobs").select("id,state,stage,error,created_at").in("state",["queued","working","failed","missing assets","review"]).order("created_at",{ascending:false}).limit(6).throwOnError(),
      db.from("founder_applications").select("id",{count:"exact",head:true}).throwOnError(),
      db.from("feedback").select("id",{count:"exact",head:true}).throwOnError(),
      db.from("analytics_events").select("event,category,created_at").gte("created_at",since.toISOString()).order("created_at",{ascending:true}).limit(5000),
    ]);
    const events=readerEvents.data||[];
    const activity=Array.from({length:7},(_,i)=>{const day=new Date(since);day.setDate(day.getDate()+i);return {label:new Intl.DateTimeFormat("en",{weekday:"short",timeZone:cfg.timezone||"UTC"}).format(day),value:events.filter(e=>new Intl.DateTimeFormat("en-CA",{timeZone:cfg.timezone||"UTC"}).format(new Date(e.created_at))===new Intl.DateTimeFormat("en-CA",{timeZone:cfg.timezone||"UTC"}).format(day)).length}});
    const eventBreakdown=[...new Set(events.map(e=>e.category||e.event))].map(name=>[name,events.filter(e=>(e.category||e.event)===name).length] as const).sort((a,b)=>b[1]-a[1]).slice(0,5);
    const recent=rows.slice(0,6);
    return <div className="overview-layout">
      <section className="studio-hero"><div><span className="eyebrow">W CONTENT ENGINE</span><h2>What are we exploring today?</h2><p>Turn your research into an editorial draft.</p><Link className="btn studio-create-ai" href={href("Create with AI")}>✳ Create with AI</Link></div><span className="hero-orbit">✳</span></section>
      <div className="overview-metrics"><div className="card"><span>Reader events</span><strong>{readerEvents.error?"—":events.length}</strong><small>{readerEvents.error?"Analytics unavailable":"Recorded interactions · last 7 days"}</small></div><div className="card"><span>Drafts</span><strong>{rows.filter(x=>x.status==="draft").length}</strong><small>Awaiting editorial review</small></div><div className="card"><span>Published</span><strong>{rows.filter(x=>x.status==="published").length}</strong><small>Live stories</small></div><div className="card"><span>AI jobs</span><strong>{jobs.data?.length||0}</strong><small>Active or needing attention</small></div></div>
      <div className="overview-columns overview-analytics"><section className="card"><div className="row between"><div><h2>Reader activity</h2><p>Recorded events · last 7 days</p></div><Link className="btn sm" href={href("Analytics")}>Analytics</Link></div>{readerEvents.error?<div className="empty"><h3>Reader data unavailable</h3><p>{readerEvents.error.message}</p></div>:events.length?<AnalyticsChart points={activity}/>:<div className="empty"><h3>No reader activity yet</h3><p>Recorded interactions will appear here.</p></div>}</section><section className="card"><h2>Event breakdown</h2><p>Counts from recorded events</p>{eventBreakdown.length?eventBreakdown.map(([name,count])=><div className="analytics-bar-row" key={name}><span>{name}</span><div className="analytics-bar-track"><i style={{width:`${Math.max(4,count/Math.max(1,...eventBreakdown.map(x=>x[1]))*100)}%`}}/></div><strong>{count}</strong></div>):<div className="empty"><h3>No event data</h3><p>Events will be grouped here after they are recorded.</p></div>}</section></div>
      <div className="overview-columns"><section className="card"><div className="row between"><h2>Recent content</h2><Link href={href("Content")}>View content</Link></div>{recent.length?recent.map(x=><Link key={x.id} className="listrow overview-story" href={href("Editor",x.id)}><span className="grow"><strong>{x.title}</strong><small>{x.kind} · {x.status}</small></span><span>{x.updated_at?new Date(x.updated_at).toLocaleDateString():"—"}</span></Link>):<div className="empty"><h3>No stories yet</h3><p>Create a draft to start your editorial workspace.</p></div>}</section><section className="card"><h2>Needs attention</h2>{jobs.data?.length?jobs.data.map(j=><Link className="listrow" key={j.id} href={href("Generation queue",j.id)}><span className={`pill ${j.state==="failed"?"red":"orange"}`}>{j.state}</span><span className="grow">{j.error||`Processing stage ${j.stage}`}</span></Link>):<div className="empty"><h3>All caught up</h3><p>No queued jobs currently need attention.</p></div>}<Link className="btn" href={href("Generation queue")}>Open generation queue</Link><p className="overview-inbox-count">Inbox: {(apps.count||0)+(feedback.count||0)} items</p></section></div>
    </div>;
  }
  if (tab === "Library" || ["Companies","Company assets","Sources"].includes(tab)) {
    const [companies,sources,stories]=await Promise.all([db.from("companies").select("domain,name,category,description,company_assets(filename,path)").order("name").throwOnError(),db.from("sources").select("id,title,url,notes,evidence").order("title").throwOnError(),db.from("stories").select("domains").throwOnError()]);
    const domainCounts=new Map<string,number>();
    for (const story of stories.data||[]) for (const domain of story.domains||[]) domainCounts.set(domain,(domainCounts.get(domain)||0)+1);
    const companyRows=await Promise.all((companies.data||[]).map(async company=>{ const asset=Array.isArray(company.company_assets)?company.company_assets[0]:company.company_assets; return { ...company, logoUrl: await signed("logos",asset?.path), storyCount: domainCounts.get(company.domain)||0 }; }));
    return <LibraryScreen companies={companyRows} sources={sources.data||[]} selectedDomain={tab==="Company assets"?id:""}/>;
  }
  const list = rows.filter((x) =>
    tab === "Market gaps" ? x.kind === "Gap" :
      tab === "Comparisons" ? x.kind === "Comparison" :
        tab === "Calendar" ? x.status === "scheduled" :
          tab === "Archived" ? x.status === "archived" :
            tab === "Articles" ? x.kind !== "Gap" : true,
  );
  return (
    <>
      {(tab === "Content" || tab === "Articles" || tab === "Market gaps" || tab === "Comparisons" || tab === "Trash" || tab === "Archived") && <><div className="content-page-head"><div><h2>Content</h2><p>Manage all your stories and opportunities.</p></div><Link className="btn content-create-action" href="/studio?tab=Create+with+AI"><Sparkles size={18}/> Create with AI</Link></div>{showTrash && !lifecycleAvailable && <div className="card empty"><h3>Trash is not available yet</h3><p>Apply the additive Studio lifecycle migration to enable trash, restore, versions and permanent deletion. Existing content remains available.</p></div>}<ContentTable rows={list} tab={tab} lifecycleAvailable={lifecycleAvailable}/></>}
    </>
  );
}
export default async function Studio({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  if (sample) notFound();
  const { user, role, cfg } = await context();
  if (!user) redirect("/auth/login?next=/studio");
  if (!role) notFound();
  const rawUserName = String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "Studio user");
  const displayUserName = rawUserName.replace(/[._-]+/g," ").replace(/\b\w/g,(letter)=>letter.toUpperCase());
  const tabs = [...primaryTabs];
  const { tab = "Dashboard", id = "", section = "", view = "Audience", range = "30", error, saved, status, operation } = await searchParams;
  const legacyTabs: Record<string, string> = { Dashboard: "Overview", Articles: "Content", "Content Engine": "Content Engine", "Market gaps": "Content", Comparisons: "Content", "Generation queue": "Content Engine", Companies: "Library", "Company assets": "Library", Sources: "Library", Calendar: "Content", Newsletter: "Inbox", "Founder applications": "Inbox", Feedback: "Inbox", "Membership & access": "Settings", "Users & roles": "Settings", Contributors: "Settings", Advertising: "Settings", Security: "Settings", "Security & audit log": "Settings", "Launch mode": "Settings", "AI & publishing": "Settings", Features: "Settings" };
  const settingsAliases: Record<string,string> = { "Launch mode":"launch", "AI & publishing":"ai", "Membership & access":"membership", Advertising:"advertising", Features:"features", "Users & roles":"team", Contributors:"team", Security:"security", "Security & audit log":"security" };
  const activeTab = legacyTabs[tab] || tab;
  const directPages=["Editor","Create with AI","Content Engine","Generation queue","Companies","Company assets","Sources","Calendar","Founder applications","Feedback","Newsletter","Membership & access","Advertising","Users & roles","Contributors","Security","Security & audit log","Trash","Archived","Market gaps","Comparisons"];
  if (!tabs.includes(activeTab) && !directPages.includes(tab) && !legacyTabs[tab]) notFound();
  const shellTab=settingsAliases[tab]||activeTab==="Settings"?"Settings":tab==="Create with AI"||tab==="Content Engine"||tab==="Generation queue"?"Content":tab==="Companies"||tab==="Company assets"||tab==="Sources"?"Library":tab==="Founder applications"||tab==="Feedback"||tab==="Newsletter"?"Inbox":tab==="Editor"||tab==="Trash"||tab==="Archived"||tab==="Market gaps"||tab==="Comparisons"?"Content":activeTab;
  return (
    <StudioShell
      currentTab={shellTab}
      headerLabel={tab === "Editor" ? "Editor" : tab === "Create with AI" ? "Create with AI" : shellTab}
      brand={<div className="row side-head"><Logo /><b>Studio</b></div>}
      themeToggle={<ThemeToggle />}
      userName={displayUserName}
      userEmail={user.email || ""}
      userRole={role === "owner" ? "Owner" : role === "editor" ? "Editor" : "Contributor"}
      demoMode={Boolean(cfg.demo)}
      items={tabs.map((label, index) => {
        const Icon = studioIcons[index] || LayoutDashboard;
        return { label, href: href(label), icon: <Icon size={17} strokeWidth={1.7} /> };
      })}
      notice={<>
        {error && <strong role="alert" className="studio-notice-error">{error}</strong>}
        {saved && <span role="status" className={`studio-notice-success ${status === "published" ? "published" : status === "scheduled" ? "scheduled" : "draft"}`}>{status === "published" ? "✓ Published successfully" : status === "scheduled" ? "✓ Scheduled successfully" : status === "review" ? "✓ Sent for review" : status === "archived" ? "✓ Archived successfully" : operation === "story" ? "✓ Draft changes saved" : operation === "asset" ? "✓ SVG uploaded and linked to this company" : "✓ Changes saved successfully"}</span>}
      </>}
    >
      <Workspace tab={settingsAliases[tab] || tab === "Membership & access" || tab === "Users & roles" || tab === "Contributors" ? "Settings" : tab === "Content" || tab === "Articles" ? "Content" : tab === "Overview" || tab === "Dashboard" ? "Overview" : tab === "Inbox" ? "Inbox" : tab} id={id} section={section || settingsAliases[tab] || ""} error={error} analyticsView={view} analyticsRange={[7,30,90].includes(Number(range))?Number(range):30} />
    </StudioShell>
  );
}
