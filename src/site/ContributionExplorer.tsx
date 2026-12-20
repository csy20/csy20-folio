"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { config } from "@/config";
import {
  curatedContributionNotes,
  describeContributionTimeline,
  formatContributionDate,
  getContributionDate,
  getContributionDomId,
  getRepositoryContributionsUrl,
  isGerritContribution,
  mergedContributionRepositories,
  mergedContributions,
  summarizeMergeTurnaround,
} from "@/data/contributions";
import { SoundContext } from "@/dock/useSound";
import { FOCUS_REPO_EVENT } from "./events";
import { prefersReducedMotion, useValuePulse } from "./motion";
import { getContributionStory, PrStoryReplay } from "./PrStoryReplay";

const featuredContributionUrls = [
  "https://github.com/redhat-et/ripwire/pull/1070",
  "https://github.com/NVIDIA/aicr/pull/3342",
  "https://dart-review.googlesource.com/c/sdk/+/575740",
  "https://dart-review.googlesource.com/c/sdk/+/558101",
  "https://dart-review.googlesource.com/c/sdk/+/569580",
  "https://github.com/semantica-agi/semantica/pull/1922",
  "https://github.com/redhat-et/ripwire/pull/244",
  "https://github.com/internetarchive/openlibrary/pull/13611",
] as const;

const featuredContributionSet = new Set<string>(featuredContributionUrls);

const featuredContributions = featuredContributionUrls.map((url) => {
  const record = mergedContributions.find((item) => item.url === url);
  if (!record) throw new Error(`Missing contribution: ${url}`);
  return record;
});

const moreContributions = mergedContributions.filter(
  (record) => !featuredContributionSet.has(record.url),
);

function openContributionByDomId(domId: string): boolean {
  const inMore = moreContributions.some(
    (record) => getContributionDomId(record) === domId,
  );
  if (inMore) {
    const moreDetails = document.getElementById(
      "more-contributions-details",
    ) as HTMLDetailsElement | null;
    if (moreDetails) moreDetails.open = true;
  }
  const target = document.getElementById(domId) as HTMLDetailsElement | null;
  if (target) {
    target.open = true;
    target.scrollIntoView?.({ block: "nearest" });
    return true;
  }
  return false;
}

const preferredRepoOrder = [
  "semantica-agi/semantica",
  "dart-lang/sdk",
  "NVIDIA/aicr",
  "redhat-et/ripwire",
  "internetarchive/openlibrary",
  "topoteretes/cognee",
  "agent-of-empires/agent-of-empires",
  "workersio/breakscale",
];

const orderedRepositories = [...mergedContributionRepositories].sort((a, b) => {
  const ai = preferredRepoOrder.indexOf(a.repository);
  const bi = preferredRepoOrder.indexOf(b.repository);
  const aRank = ai === -1 ? Number.MAX_SAFE_INTEGER : ai;
  const bRank = bi === -1 ? Number.MAX_SAFE_INTEGER : bi;
  return (
    aRank - bRank ||
    b.merged - a.merged ||
    a.repository.localeCompare(b.repository)
  );
});

const pillIndicatorClass =
  "border-[color-mix(in_srgb,var(--pr)_55%,var(--line))] bg-[color-mix(in_srgb,var(--pr)_12%,var(--card))]";
const activePillClass = "border-transparent bg-transparent text-[var(--ink)]";
const idlePillClass =
  "border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:border-[var(--ink-faint)] hover:text-[var(--ink)]";

type ElementWithScopedTransition = HTMLElement & {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>;
  };
};

function runScopedTransition(
  scopeEl: HTMLElement | null,
  updateDOM: () => void,
) {
  const el = scopeEl as ElementWithScopedTransition | null;
  if (
    !el ||
    typeof el.startViewTransition !== "function" ||
    prefersReducedMotion()
  ) {
    updateDOM();
    return;
  }

  try {
    const transition = el.startViewTransition(() => {
      flushSync(updateDOM);
    });
    transition.ready?.catch(() => {});
  } catch {
    updateDOM();
  }
}

const monthFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function buildMonthlySparkline(records: readonly (typeof mergedContributions)[number][]) {
  const counts = new Map<string, number>();
  for (const record of records) {
    const key = (record.mergedAt ?? record.createdAt).slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const keys = [...counts.keys()].sort();
  if (keys.length === 0) return [];
  const start = new Date(`${keys[0]}-01T00:00:00Z`);
  const end = new Date(`${keys.at(-1)}-01T00:00:00Z`);
  const series: { key: string; label: string; count: number }[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const key = cursor.toISOString().slice(0, 7);
    series.push({
      key,
      label: monthFmt.format(cursor),
      count: counts.get(key) ?? 0,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return series;
}

function TurnaroundBar({
  records,
}: {
  records: typeof mergedContributions;
}) {
  const summary = summarizeMergeTurnaround(records);
  const monthly = buildMonthlySparkline(records);
  const maxMonth = Math.max(1, ...monthly.map((m) => m.count));
  const samePulsing = useValuePulse(summary.sameDay);
  const weekPulsing = useValuePulse(summary.withinWeek);
  const longerPulsing = useValuePulse(summary.longer);
  if (summary.total === 0) return null;

  const samePct = (summary.sameDay / summary.total) * 100;
  const weekPct = (summary.withinWeek / summary.total) * 100;
  const longerPct = (summary.longer / summary.total) * 100;

  return (
    <div
      aria-label="Pull request merge turnaround distribution"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--card)] px-3 py-2 font-mono text-[11px] text-[var(--ink-faint)]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[var(--ink-soft)]">Merge velocity</span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--pr)]" />
          <strong className={`font-medium text-[var(--ink)] ${samePulsing ? "is-count-pulse" : ""}`}>
            {summary.sameDay}
          </strong>{" "}
          same-day
        </span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-[color-mix(in_srgb,var(--pr)_55%,transparent)]"
          />
          <strong className={`font-medium text-[var(--ink)] ${weekPulsing ? "is-count-pulse" : ""}`}>
            {summary.withinWeek}
          </strong>{" "}
          1–7d
        </span>
        {summary.longer > 0 ? (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_25%,transparent)]"
            />
            <strong className={`font-medium text-[var(--ink)] ${longerPulsing ? "is-count-pulse" : ""}`}>
              {summary.longer}
            </strong>{" "}
            &gt;7d
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {monthly.length > 1 ? (
          <svg
            aria-label="Monthly merge cadence"
            role="img"
            width={monthly.length * 7 + (monthly.length - 1) * 2}
            height={16}
            className="overflow-visible"
          >
            {monthly.map((item, idx) => {
              const barH = item.count === 0 ? 2 : Math.max(4, Math.round((item.count / maxMonth) * 16));
              return (
                <rect
                  key={item.key}
                  x={idx * 9}
                  y={16 - barH}
                  width={7}
                  height={barH}
                  rx={1.5}
                  fill={
                    item.count === 0
                      ? "color-mix(in srgb, var(--ink) 14%, transparent)"
                      : "var(--pr)"
                  }
                  opacity={item.count === 0 ? 0.6 : 0.45 + (item.count / maxMonth) * 0.55}
                >
                  <title>{`${item.label}: ${item.count} ${item.count === 1 ? "merge" : "merges"}`}</title>
                </rect>
              );
            })}
          </svg>
        ) : null}
        <div
          aria-hidden="true"
          className="flex h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-[var(--logo-well)]"
        >
          <span
            className="h-full bg-[var(--pr)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `${samePct}%` }}
          />
          <span
            className="h-full bg-[color-mix(in_srgb,var(--pr)_55%,transparent)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `${weekPct}%` }}
          />
          <span
            className="h-full bg-[color-mix(in_srgb,var(--ink)_25%,transparent)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ width: `${longerPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function ContributionList({
  records,
  animKey,
}: {
  records: typeof mergedContributions;
  animKey?: string;
}) {
  return (
    <ol key={animKey} className="repo-row-enter">
      {records.map((record) => {
        const timeline = describeContributionTimeline(record);
        const isGerrit = isGerritContribution(record);
        const note = curatedContributionNotes[record.url];
        const story = getContributionStory(record.url);
        return (
          <li key={record.url} className="draw-row border-t border-[var(--line)]">
            <details id={getContributionDomId(record)} className="group/pr">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 marker:content-none [&::-webkit-details-marker]:hidden">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2 font-mono text-[12px] text-[var(--ink-faint)] [overflow-wrap:anywhere]">
                    <span className="rounded border border-[var(--line)] px-1.5 text-[10px] text-[var(--pr)]">
                      merged
                    </span>
                    {record.repository}#{record.number} ·{" "}
                    {formatContributionDate(getContributionDate(record))}
                  </span>
                  <span className="draw-link mt-1 inline-block max-w-full text-[15px] leading-6">
                    {record.title}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="mt-1 shrink-0 font-mono text-[14px] leading-none text-[var(--ink-faint)] transition-transform group-open/pr:rotate-45"
                >
                  +
                </span>
              </summary>
              <div className="show-all-panel">
                <div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pb-3 font-mono text-[12px] text-[var(--ink-soft)]">
                    <dt className="text-[var(--ink-faint)]">Opened</dt>
                    <dd>{timeline.opened}</dd>
                    {timeline.merged ? (
                      <>
                        <dt className="text-[var(--ink-faint)]">Merged</dt>
                        <dd>
                          {timeline.merged}
                          {timeline.daysToMerge !== null
                            ? timeline.daysToMerge === 0
                              ? " · same day"
                              : ` · after ${timeline.daysToMerge} ${timeline.daysToMerge === 1 ? "day" : "days"}`
                            : null}
                        </dd>
                      </>
                    ) : null}
                    {note ? (
                      <>
                        <dt className="text-[var(--ink-faint)]">Context</dt>
                        <dd className="max-w-[60ch] font-sans text-[13px] leading-5 text-[var(--ink-soft)]">
                          {note}
                        </dd>
                      </>
                    ) : null}
                  </dl>
                  {story ? (
                    <PrStoryReplay
                      stages={story}
                      repoLabel={`${record.repository}#${record.number}`}
                    />
                  ) : null}
                  <a
                    href={record.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="page-link mb-4 inline-block text-[13px] text-[var(--ink-soft)] underline-offset-4 hover:underline"
                  >
                    {isGerrit
                      ? "View change on Gerrit"
                      : "View pull request on GitHub"}
                  </a>
                </div>
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

function shortRepoLabel(repository: string): string {
  const [owner, name] = repository.split("/");
  if (owner === "NVIDIA" || owner === "dart-lang") return repository;
  return name ?? repository;
}

function ContributionConstellation({
  selectedRepo,
  onSelectRepo,
}: {
  selectedRepo: string | null;
  onSelectRepo: (repo: string | null) => void;
}) {
  const cx = 240;
  const cy = 116;
  const rx = 160;
  const ry = 72;
  const count = orderedRepositories.length;

  return (
    <figure
      aria-label="Upstream repositories constellation graph"
      className="mb-4 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] p-3"
    >
      <svg
        viewBox="0 0 480 232"
        className="h-auto w-full select-none"
        role="img"
        aria-label={`Radial graph connecting csy20 to ${count} upstream repositories`}
      >
        {orderedRepositories.map((item, index) => {
          const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
          const x = cx + Math.cos(angle) * rx;
          const y = cy + Math.sin(angle) * ry;
          const active = selectedRepo === item.repository;
          const dimmed = selectedRepo !== null && !active;

          return (
            <line
              key={`edge-${item.repository}`}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke={active ? "var(--pr)" : "var(--line)"}
              strokeWidth={active ? 1.8 : 1.1}
              opacity={dimmed ? 0.25 : 1}
              className={`transition-all duration-200 ${active ? "constellation-edge-active" : ""}`}
            />
          );
        })}

        <g
          role="button"
          tabIndex={0}
          aria-label="Show all repositories"
          onClick={() => onSelectRepo(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelectRepo(null);
            }
          }}
          className="constellation-node cursor-pointer focus:outline-none"
        >
          <circle
            cx={cx}
            cy={cy}
            r={27}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.5}
            strokeDasharray="3 2"
            className="constellation-focus-halo opacity-0 transition-opacity"
          />
          <circle
            cx={cx}
            cy={cy}
            r={22}
            fill="var(--logo-well)"
            stroke={selectedRepo === null ? "var(--accent)" : "var(--line)"}
            strokeWidth={1.5}
            className="constellation-ring"
          />
          <text
            x={cx}
            y={cy + 3.5}
            textAnchor="middle"
            fill="var(--ink)"
            fontSize="10.5"
            fontFamily="var(--font-geist-mono), monospace"
          >
            csy20
          </text>
        </g>

        {orderedRepositories.map((item, index) => {
          const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
          const x = cx + Math.cos(angle) * rx;
          const y = cy + Math.sin(angle) * ry;
          const radius = Math.min(18, 9 + item.merged * 1.4);
          const active = selectedRepo === item.repository;
          const dimmed = selectedRepo !== null && !active;
          const labelY = y < cy ? y - radius - 6 : y + radius + 12;

          return (
            <g
              key={item.repository}
              role="button"
              tabIndex={0}
              aria-label={`Filter by ${item.repository} (${item.merged} merged)`}
              onClick={() => onSelectRepo(active ? null : item.repository)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectRepo(active ? null : item.repository);
                }
              }}
              opacity={dimmed ? 0.42 : 1}
              style={{ ["--d" as string]: `${index * 45}ms` }}
              className="constellation-node constellation-node-enter cursor-pointer transition-opacity duration-200 focus:outline-none"
            >
              <circle cx={x} cy={y} r={Math.max(22, radius + 8)} fill="transparent" />
              <circle
                cx={x}
                cy={y}
                r={radius + 5}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.5}
                strokeDasharray="3 2"
                className="constellation-focus-halo opacity-0 transition-opacity"
              />
              <circle
                cx={x}
                cy={y}
                r={radius}
                fill={
                  active
                    ? "color-mix(in srgb, var(--pr) 24%, var(--page-bg))"
                    : "var(--logo-well)"
                }
                stroke={active ? "var(--pr)" : "var(--ink-faint)"}
                strokeWidth={active ? 1.8 : 1.1}
                className="constellation-ring"
              />
              <text
                x={x}
                y={y + 3.5}
                textAnchor="middle"
                fill="var(--ink)"
                fontSize="10"
                fontFamily="var(--font-geist-mono), monospace"
              >
                {item.merged}
              </text>
              <text
                x={x}
                y={labelY}
                textAnchor="middle"
                fill={active ? "var(--ink)" : "var(--ink-soft)"}
                fontSize="9.5"
                fontFamily="var(--font-geist-mono), monospace"
              >
                {shortRepoLabel(item.repository)}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-center font-mono text-[10px] text-[var(--ink-faint)]">
        Click any upstream node to filter merged pull requests below · center resets
      </p>
    </figure>
  );
}

export function ContributionExplorer() {
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "graph">("list");
  const scopeRef = useRef<HTMLDivElement>(null);
  const pillGroupRef = useRef<HTMLDivElement>(null);
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingHashRef = useRef<string | null>(null);
  const [pillRect, setPillRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 0, ready: false });
  const sound = useContext(SoundContext);

  useEffect(() => {
    const group = pillGroupRef.current;
    const key = selectedRepo ?? "__all__";
    const syncPill = () => {
      const target = pillRefs.current[key];
      if (!group || !target || target.offsetWidth === 0) return;
      setPillRect({
        left: target.offsetLeft,
        top: target.offsetTop,
        width: target.offsetWidth,
        height: target.offsetHeight,
        ready: true,
      });
    };

    syncPill();
    if (!group || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(syncPill);
    observer.observe(group);
    return () => observer.disconnect();
  }, [selectedRepo]);

  const selectRepoWithTransition = (nextRepo: string | null) => {
    sound?.playDockTick();
    runScopedTransition(scopeRef.current, () => {
      setSelectedRepo(nextRepo);
    });
    window.dispatchEvent(
      new CustomEvent(FOCUS_REPO_EVENT, {
        detail: { repository: nextRepo, source: "explorer" },
      }),
    );
  };

  useEffect(() => {
    const onExternalFocusRepo = (event: Event) => {
      const detail = (
        event as CustomEvent<{ repository?: string | null; source?: string }>
      ).detail;
      if (detail?.source === "explorer") return;
      const nextRepo = detail?.repository ?? null;
      setSelectedRepo(nextRepo);
    };
    window.addEventListener(FOCUS_REPO_EVENT, onExternalFocusRepo);
    return () => window.removeEventListener(FOCUS_REPO_EVENT, onExternalFocusRepo);
  }, []);

  useEffect(() => {
    const syncPrHash = () => {
      const hash = window.location.hash;
      if (!hash.startsWith("#pr-")) return;
      const domId = hash.slice(1);
      if (!openContributionByDomId(domId)) {
        const matchingRecord = mergedContributions.find(
          (record) => getContributionDomId(record) === domId,
        );
        if (matchingRecord) {
          pendingHashRef.current = domId;
          setQuery("");
          setSelectedRepo(null);
        }
      }
    };

    syncPrHash();
    window.addEventListener("hashchange", syncPrHash);
    return () => window.removeEventListener("hashchange", syncPrHash);
  }, []);

  useEffect(() => {
    if (selectedRepo !== null || !pendingHashRef.current) return;
    const domId = pendingHashRef.current;
    pendingHashRef.current = null;
    openContributionByDomId(domId);
  }, [selectedRepo]);

  const normalizedQuery = query.trim().toLowerCase();
  const baseContributions = selectedRepo
    ? mergedContributions.filter((record) => record.repository === selectedRepo)
    : mergedContributions;
  const searchMatchedContributions = normalizedQuery
    ? baseContributions.filter((record) => {
        const haystack = `${record.repository}#${record.number} ${record.title}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : null;
  const filteredContributions = selectedRepo ? baseContributions : null;

  const activeRecords = searchMatchedContributions ?? filteredContributions ?? mergedContributions;

  const repoMergedQueryUrl = selectedRepo
    ? getRepositoryContributionsUrl(selectedRepo, config.githubUsername)
    : null;

  return (
    <div ref={scopeRef}>
      <div
        ref={pillGroupRef}
        role="group"
        aria-label="Filter pull requests by repository"
        className="relative mt-6 mb-4 flex flex-wrap gap-1.5 font-mono text-[11.5px]"
      >
        {pillRect.ready ? (
          <span
            aria-hidden="true"
            className={`pill-indicator pointer-events-none absolute rounded-lg border transition-[transform,width,height] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${pillIndicatorClass}`}
            style={{
              width: pillRect.width,
              height: pillRect.height,
              transform: `translate(${pillRect.left}px, ${pillRect.top}px)`,
            }}
          />
        ) : null}
        <button
          ref={(el) => {
            pillRefs.current["__all__"] = el;
          }}
          type="button"
          aria-pressed={selectedRepo === null}
          onClick={() => selectRepoWithTransition(null)}
          className={`folio-btn relative z-10 cursor-pointer rounded-lg border px-2.5 py-1 transition-colors ${
            selectedRepo === null
              ? pillRect.ready
                ? activePillClass
                : `${pillIndicatorClass} text-[var(--ink)]`
              : idlePillClass
          }`}
        >
          All
          <span className="ml-1.5 tabular-nums text-[var(--ink-faint)]">
            {mergedContributions.length}
          </span>
        </button>
        {orderedRepositories.map((item) => {
          const active = selectedRepo === item.repository;
          return (
            <button
              key={item.repository}
              ref={(el) => {
                pillRefs.current[item.repository] = el;
              }}
              type="button"
              aria-pressed={active}
              onClick={() =>
                selectRepoWithTransition(active ? null : item.repository)
              }
              className={`folio-btn relative z-10 cursor-pointer rounded-lg border px-2.5 py-1 transition-colors ${
                active
                  ? pillRect.ready
                    ? activePillClass
                    : `${pillIndicatorClass} text-[var(--ink)]`
                  : idlePillClass
              }`}
            >
              {item.repository}
              <span className="ml-1.5 tabular-nums text-[var(--ink-faint)]">
                {item.merged}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[11rem] flex-1">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter PRs…"
            aria-label="Filter pull requests"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 pr-16 font-mono text-[11.5px] text-[var(--ink)] placeholder:text-[var(--ink-faint)] transition-colors focus:border-[var(--accent)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {normalizedQuery ? (
            <div className="absolute inset-y-0 right-1.5 flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--ink-faint)]">
              <span className="tabular-nums">
                {activeRecords.length}/{baseContributions.length}
              </span>
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  sound?.playDockTick();
                  setQuery("");
                }}
                className="folio-btn cursor-pointer rounded px-1 py-0.5 hover:bg-[var(--logo-well)] hover:text-[var(--ink)]"
              >
                ×
              </button>
            </div>
          ) : null}
        </div>
        <div
          role="group"
          aria-label="Open source view mode"
          className="relative inline-grid shrink-0 grid-cols-2 rounded-lg border border-[var(--line)] bg-[var(--card)] p-0.5 font-mono text-[11px]"
        >
          <span
            aria-hidden="true"
            className="pill-indicator pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-[var(--logo-well)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform:
                viewMode === "graph" ? "translateX(100%)" : "translateX(0%)",
            }}
          />
          <button
            type="button"
            aria-pressed={viewMode === "list"}
            onClick={() => {
              sound?.playDockTick();
              setViewMode("list");
            }}
            className={`folio-btn relative z-10 cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
              viewMode === "list"
                ? "text-[var(--ink)]"
                : "text-[var(--ink-faint)] hover:text-[var(--ink)]"
            }`}
          >
            List
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "graph"}
            onClick={() => {
              sound?.playDockTick();
              setViewMode("graph");
            }}
            className={`folio-btn relative z-10 cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
              viewMode === "graph"
                ? "text-[var(--ink)]"
                : "text-[var(--ink-faint)] hover:text-[var(--ink)]"
            }`}
          >
            Graph
          </button>
        </div>
      </div>

      {activeRecords.length > 0 ? (
        <div className="mb-3">
          <TurnaroundBar records={activeRecords} />
        </div>
      ) : null}

      {viewMode === "graph" ? (
        <ContributionConstellation
          selectedRepo={selectedRepo}
          onSelectRepo={selectRepoWithTransition}
        />
      ) : null}

      {searchMatchedContributions ? (
        searchMatchedContributions.length > 0 ? (
          <ContributionList
            records={searchMatchedContributions}
            animKey={`q-${selectedRepo ?? "all"}-${normalizedQuery}`}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] py-6 font-mono text-[12px] text-[var(--ink-faint)]">
            <span>No merged PRs match &ldquo;{query.trim()}&rdquo;.</span>
            <button
              type="button"
              onClick={() => {
                sound?.playDockTick();
                setQuery("");
              }}
              className="folio-btn cursor-pointer text-[var(--ink-soft)] underline-offset-4 hover:text-[var(--ink)] hover:underline"
            >
              Clear search
            </button>
          </div>
        )
      ) : selectedRepo && filteredContributions && repoMergedQueryUrl ? (
        <div>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3 font-mono text-[12px] text-[var(--ink-faint)]">
            <span>
              {filteredContributions.length} merged{" "}
              {filteredContributions.length === 1 ? "PR" : "PRs"} in{" "}
              <a
                href={repoMergedQueryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="page-link text-[var(--ink)] underline-offset-4 hover:underline"
              >
                {selectedRepo} ↗
              </a>
            </span>
            <button
              type="button"
              onClick={() => selectRepoWithTransition(null)}
              className="folio-btn cursor-pointer text-[var(--ink-soft)] underline-offset-4 hover:text-[var(--ink)] hover:underline"
            >
              Show all repos
            </button>
          </div>
          <ContributionList records={filteredContributions} animKey={selectedRepo} />
        </div>
      ) : (
        <>
          <ContributionList records={featuredContributions} animKey="__featured__" />
          {moreContributions.length > 0 ? (
            <details id="more-contributions-details" className="group">
              <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 border-t border-[var(--line)] py-3 text-[13px] text-[var(--ink-soft)] marker:content-none [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">
                  Show all {mergedContributions.length}
                </span>
                <span className="hidden group-open:inline">Show less</span>
                <span className="font-mono text-[11px] text-[var(--ink-faint)] group-open:hidden">
                  {moreContributions.length} more
                </span>
              </summary>
              <div className="show-all-panel">
                <div>
                  <ContributionList records={moreContributions} />
                </div>
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
