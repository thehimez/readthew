"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { change } from "./actions";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  FileText,
  GitCompareArrows,
  Image as ImageIcon,
  Info,
  LoaderCircle,
  LockKeyhole,
  TriangleAlert,
  Trash2,
  X,
} from "lucide-react";

const stages = [
  "Received",
  "Parsed",
  "AI output",
  "Validated",
  "Companies",
  "Content split",
  "References",
  "Draft saved",
  "Assets",
];

type Story = { id: string; title: string; kind: string; status?: string };
type CompanyAsset = { domain: string; filename: string; found: boolean };
export type QueueJob = {
  id: string;
  title: string;
  kind: string;
  state: string;
  stage: number;
  error?: string | null;
  notification?: string | null;
  generation?: { provider?: string; model?: string } | null;
  hasStory?: boolean;
  gapCount?: number;
  stories: Story[];
  hasPublicStories?: boolean;
  companies: CompanyAsset[];
  retryForm?: ReactNode;
  uploadForms?: ReactNode[];
};

function DeleteSubmit() {
  const { pending } = useFormStatus();
  return <button className="gq-delete-submit" type="submit" disabled={pending}>{pending ? "Deleting…" : "Delete queue item"}</button>;
}

function labelForState(state: string) {
  if (state === "review") return "Ready for review";
  if (state === "missing assets") return "Needs asset";
  if (["queued", "working"].includes(state)) return "Processing";
  if (state === "failed") return "Failed";
  return state.replaceAll("_", " ");
}

function readableModel(generation?: QueueJob["generation"]) {
  if (!generation) return "";
  const provider = generation.provider
    ? generation.provider.charAt(0).toUpperCase() + generation.provider.slice(1)
    : "AI";
  const model = generation.model?.split("/").at(-1)?.replaceAll("-", " ");
  return model ? `${provider} ${model}` : provider;
}

function StageTrack({ job }: { job: QueueJob }) {
  const processing = ["queued", "working"].includes(job.state);
  const missingAsset = job.state === "missing assets";
  const fallback = job.state === "review" && !job.generation;
  const completed = missingAsset
    ? 8
    : Math.min(9, Math.max(0, Number(job.stage) || 0));
  const active = processing ? Math.min(completed, 8) : -1;
  const warningIndex = missingAsset ? 8 : fallback ? 2 : -1;
  const progressCount = missingAsset ? 8 : completed;

  return (
    <section className="gq-progress" aria-label="Generation progress">
      <div className="gq-progress-heading">
        <strong>Generation progress</strong>
        <span>{progressCount} of 9 stages completed</span>
      </div>
      <div className="gq-stage-scroll">
        <ol className="gq-stages">
          {stages.map((label, index) => {
            const warned = index === warningIndex;
            const done = index < completed && !warned;
            const current = index === active && !warned;
            return (
              <li
                className={`gq-stage${done ? " is-done" : ""}${warned ? " is-warning" : ""}${current ? " is-current" : ""}`}
                key={label}
              >
                <span className="gq-stage-dot" aria-hidden="true">
                  {warned ? (
                    <TriangleAlert size={19} strokeWidth={1.8} />
                  ) : done ? (
                    <Check size={20} strokeWidth={2} />
                  ) : current ? (
                    <LoaderCircle size={20} className="gq-spin" />
                  ) : (
                    <span className="gq-stage-empty" />
                  )}
                </span>
                <span className="gq-stage-label">{label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function DetailGroup({
  icon,
  title,
  count,
  children,
  open,
  onToggle,
}: {
  icon: ReactNode;
  title: string;
  count: string;
  children?: ReactNode;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <section className="gq-detail-group">
      <button
        className="gq-detail-toggle"
        type="button"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="gq-detail-name">{icon}<strong>{title}</strong></span>
        <span className="gq-detail-count">{count}</span>
        <ChevronDown size={18} className={open ? "is-open" : ""} />
      </button>
      {open && <div className="gq-detail-body">{children}</div>}
    </section>
  );
}

export function GenerationQueue({
  jobs,
  demo,
  selectedId = "",
}: {
  jobs: QueueJob[];
  demo: boolean;
  selectedId?: string;
}) {
  const [openJob, setOpenJob] = useState(selectedId);
  const [openGroup, setOpenGroup] = useState<Record<string, boolean>>({});
  const [deleteJob, setDeleteJob] = useState<QueueJob | null>(null);
  const deleteDialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedId && jobs.some((job) => job.id === selectedId)) {
      const frame = requestAnimationFrame(() => setOpenJob(selectedId));
      return () => cancelAnimationFrame(frame);
    }
  }, [selectedId, jobs]);

  useEffect(() => {
    if (!deleteJob) return;
    deleteDialog.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDeleteJob(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteJob]);

  function toggleGroup(key: string) {
    setOpenGroup((current) => ({ ...current, [key]: !current[key] }));
  }

  function openMissingAsset(job: QueueJob) {
    setOpenJob(job.id);
    setOpenGroup((current) => ({ ...current, [`${job.id}:assets`]: true }));
    requestAnimationFrame(() =>
      document.getElementById(`gq-assets-${job.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  }

  return (
    <section className="gq-board" aria-label="Generation queue">
      <header className="gq-intro">
        <p>Track your research from submission to editorial review.</p>
        <span className="gq-job-count"><i />{demo ? "Demo · " : ""}{jobs.length} {jobs.length === 1 ? "job" : "jobs"}</span>
      </header>

      <div className="gq-list">
        {jobs.map((job) => {
          const expanded = openJob === job.id;
          const ready = job.state === "review";
          const missing = job.state === "missing assets";
          const processing = ["queued", "working"].includes(job.state);
          const statusClass = ready ? "ready" : missing || processing ? "attention" : "failed";
          const articles = job.stories.filter((story) => story.kind !== "Gap");
          const gaps = job.stories.filter((story) => story.kind === "Gap");
          const articleCount = articles.length || (job.hasStory && job.kind !== "Gap" ? 1 : 0);
          const gapCount = Math.max(gaps.length, job.gapCount || 0);
          const meta = [job.kind, demo ? "Example" : "Submitted"];
          if (articleCount) meta.push(`${articleCount} ${articleCount === 1 ? "article" : "articles"}`);
          if (gapCount) meta.push(`${gapCount} ${gapCount === 1 ? "gap" : "gaps"}`);
          if (!articleCount && !gapCount && readableModel(job.generation)) meta.push(readableModel(job.generation));
          const progressCount = missing ? 8 : Math.min(9, Math.max(0, Number(job.stage) || 0));
          const draftStory = articles[0] || job.stories[0];
          const fallback = ready && !job.generation;
          const isOnlyGaps = job.kind === "Gap";

          return (
            <article className={`gq-job${expanded ? " is-expanded" : ""}`} key={job.id}>
              <div className="gq-job-summary">
                <span className="gq-job-icon" aria-hidden="true"><GitCompareArrows size={24} strokeWidth={1.8} /></span>
                <button
                  className="gq-job-main"
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenJob(expanded ? "" : job.id)}
                >
                  <strong className="gq-job-title">{job.title}</strong>
                  <span className="gq-job-meta">{meta.map((part, i) => <span key={`${part}-${i}`}>{i > 0 && <i />} {part}</span>)}</span>
                </button>
                <div className="gq-job-status-side">
                  <span className={`gq-status ${statusClass}`}>
                    {ready ? <CheckCircle2 size={18} /> : missing || job.state === "failed" ? <CircleAlert size={18} /> : <LoaderCircle size={18} className="gq-spin" />}
                    {labelForState(job.state)}
                  </span>
                  <span className="gq-job-stage-count">{progressCount}/9</span>
                  {processing && <span className="gq-mini-progress" aria-label={`${progressCount} of 9 stages`}><i style={{ width: `${Math.max(5, (progressCount / 9) * 100)}%` }} /></span>}
                  <button
                    className="gq-delete-trigger"
                    type="button"
                    aria-label={`Delete ${job.title} from generation queue`}
                    title="Delete queue item"
                    onClick={() => setDeleteJob(job)}
                  ><Trash2 size={17} /></button>
                  <button
                    className="gq-expand-button"
                    type="button"
                    aria-label={`${expanded ? "Collapse" : "Expand"} ${job.title}`}
                    aria-expanded={expanded}
                    onClick={() => setOpenJob(expanded ? "" : job.id)}
                  ><ChevronDown size={19} className={expanded ? "is-open" : ""} /></button>
                </div>
              </div>

              {expanded && (
                <div className="gq-job-details">
                  <StageTrack job={job} />

                  {fallback && (
                    <div className="gq-callout neutral">
                      <Info size={19} />
                      <div><strong>AI generation</strong><p>Source parsing fallback used. This draft was assembled from the source; AI generation was not completed.</p></div>
                    </div>
                  )}
                  {missing && (
                    <div className="gq-callout neutral">
                      <Info size={19} />
                      <div><strong>Company asset lookup</strong><p>Missing {job.companies.filter((company) => !company.found).map((company) => company.filename).join(", ") || "company SVG"}. Upload a verified SVG to continue.</p></div>
                    </div>
                  )}
                  {job.state === "failed" && job.error && (
                    <div className="gq-callout error"><AlertCircle size={19} /><div><strong>Processing stopped</strong><p>{job.error}</p></div></div>
                  )}
                  {processing && job.notification && (
                    <div className="gq-callout neutral"><Info size={19} /><div><strong>Processing update</strong><p>{job.notification}</p></div></div>
                  )}

                  <div className="gq-detail-groups">
                    <DetailGroup
                      icon={<FileText size={18} />}
                      title={isOnlyGaps ? "Market gap drafts" : `${job.kind} draft`}
                      count={isOnlyGaps ? (gaps.length ? `${gaps.length} ${gaps.length === 1 ? "draft" : "drafts"}` : "None") : `${articleCount} ${articleCount === 1 ? "draft" : "drafts"}`}
                      open={!!openGroup[`${job.id}:draft`]}
                      onToggle={() => toggleGroup(`${job.id}:draft`)}
                    >
                      {articles.length || gaps.length ? (
                        <ul className="gq-link-list">
                          {(isOnlyGaps ? gaps : articles).map((story) => (
                            <li key={story.id}><Link href={`/studio?tab=Editor&id=${encodeURIComponent(story.id)}`}>{story.title}<ArrowUpRight size={15} /></Link></li>
                          ))}
                        </ul>
                      ) : <p className="gq-empty-note">Draft not saved yet.</p>}
                    </DetailGroup>

                    {!isOnlyGaps && (
                      <DetailGroup
                        icon={<LockKeyhole size={18} />}
                        title="Market gap drafts"
                        count={gapCount ? `${gapCount} ${gapCount === 1 ? "draft" : "drafts"}` : "None"}
                        open={!!openGroup[`${job.id}:gaps`]}
                        onToggle={() => toggleGroup(`${job.id}:gaps`)}
                      >
                        {gaps.length ? (
                          <ul className="gq-link-list">
                            {gaps.map((story) => <li key={story.id}><Link href={`/studio?tab=Editor&id=${encodeURIComponent(story.id)}`}>{story.title}<ArrowUpRight size={15} /></Link></li>)}
                          </ul>
                        ) : <p className="gq-empty-note">None</p>}
                      </DetailGroup>
                    )}

                    <div id={`gq-assets-${job.id}`}>
                      <DetailGroup
                        icon={<ImageIcon size={18} />}
                        title="Company assets"
                        count={`${job.companies.filter((company) => company.found).length} found${job.companies.some((company) => !company.found) ? ` · ${job.companies.filter((company) => !company.found).length} missing` : ""}`}
                        open={!!openGroup[`${job.id}:assets`]}
                        onToggle={() => toggleGroup(`${job.id}:assets`)}
                      >
                        {job.companies.length ? (
                          <>
                            <ul className="gq-asset-list">
                              {job.companies.map((company) => (
                                <li key={company.domain}><span>{company.filename}</span><span className={company.found ? "found" : "not-found"}>{company.found ? "Found" : "Missing"}</span></li>
                              ))}
                            </ul>
                            {job.uploadForms?.length ? <div className="gq-upload-forms">{job.uploadForms}</div> : null}
                          </>
                        ) : <p className="gq-empty-note">No company assets were identified.</p>}
                      </DetailGroup>
                    </div>
                  </div>

                  <footer className="gq-job-footer">
                    <span className={missing ? "needs-action" : ""}>
                      {missing ? <><CircleAlert size={17} />Draft saved · Waiting for SVG</> : ready ? <><CheckCircle2 size={17} />Unpublished · Editorial approval required</> : processing ? <><LoaderCircle size={17} className="gq-spin" />Generation in progress</> : job.state === "failed" ? <><CircleAlert size={17} />Processing failed</> : <><CheckCircle2 size={17} />{job.notification || "Research received"}</>}
                    </span>
                    {missing ? (
                      <button type="button" className="gq-action-button" onClick={() => openMissingAsset(job)}><ImageIcon size={18} />Upload SVG</button>
                    ) : ready && draftStory ? (
                      <Link className="gq-action-button" href={`/studio?tab=Editor&id=${encodeURIComponent(draftStory.id)}`}><FileText size={18} />Edit draft<ArrowUpRight size={17} /></Link>
                    ) : job.retryForm ? job.retryForm : null}
                  </footer>
                </div>
              )}
            </article>
          );
        })}
        {!jobs.length && <div className="gq-empty">No research jobs yet. Submit research from Content Engine to see its progress here.</div>}
      </div>
      {deleteJob && (
        <div className="modal-wrap gq-delete-wrap" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteJob(null); }}>
          <div className="modal gq-delete-dialog" ref={deleteDialog} role="alertdialog" aria-modal="true" aria-labelledby="gq-delete-title" aria-describedby="gq-delete-description" tabIndex={-1}>
            <button className="gq-delete-close" type="button" aria-label="Close dialog" onClick={() => setDeleteJob(null)}><X size={19} /></button>
            <span className="gq-delete-icon"><Trash2 size={20} /></span>
            <h2 id="gq-delete-title">Delete this queue item?</h2>
            <p id="gq-delete-description">“{deleteJob.title}” and its generation history will be permanently removed from the queue.</p>
            {deleteJob.hasPublicStories && <p className="gq-delete-warning">This job has an article that is published or scheduled. Selecting the option below will also remove that content from the site.</p>}
            {["queued", "working"].includes(deleteJob.state) && <p className="gq-delete-warning">If a worker is processing it now, its current request may finish, but it will not save further results after deletion.</p>}
            <form action={change}>
              <input type="hidden" name="op" value="delete-job" />
              <input type="hidden" name="tab" value="Generation queue" />
              <input type="hidden" name="id" value={deleteJob.id} />
              <label className="gq-delete-check">
                <input type="checkbox" name="delete_related" />
                <span><strong>Also delete the generated article and its market gap drafts</strong><small>Leave this unchecked to keep the drafts and remove only the queue history.</small></span>
              </label>
              <div className="gq-delete-actions">
                <button className="gq-delete-cancel" type="button" onClick={() => setDeleteJob(null)}>Cancel</button>
                <DeleteSubmit />
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
