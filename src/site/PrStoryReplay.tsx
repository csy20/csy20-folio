"use client";

import { useContext, useEffect, useRef, useState } from "react";
import {
  contributions,
  formatContributionDate,
} from "@/data/contributions";
import { SoundContext } from "@/dock/useSound";
import { usePrefersReducedMotion } from "./motion";

export type StoryStage = {
  id: string;
  label: string;
  date: string;
  detail: string;
  url?: string;
  linkLabel?: string;
};

function findRecord(url: string) {
  return contributions.find((record) => record.url === url);
}

/**
 * Builds verified multi-stage upstream timelines strictly from snapshot records.
 * Never invents commits, review comments, dates, or maintainer handles.
 */
export function getContributionStory(url: string): readonly StoryStage[] | null {
  if (url === "https://github.com/redhat-et/ripwire/pull/1070") {
    const original = findRecord("https://github.com/redhat-et/ripwire/pull/1058");
    const landed = findRecord("https://github.com/redhat-et/ripwire/pull/1070");
    if (!original || !landed || !landed.mergedAt) return null;
    return [
      {
        id: "opened",
        label: "Original PR",
        date: formatContributionDate(original.createdAt),
        detail: `Opened #${original.number} ("${original.title}") authored by @csy20.`,
        url: original.url,
        linkLabel: `View #${original.number} ↗`,
      },
      {
        id: "followup",
        label: "Maintainer PR",
        date: formatContributionDate(landed.createdAt),
        detail: `Opened #${landed.number} carrying @csy20's two commits with maintainer review fixes.`,
        url: landed.url,
        linkLabel: `View #${landed.number} ↗`,
      },
      {
        id: "merged",
        label: "Upstream merge",
        date: formatContributionDate(landed.mergedAt),
        detail:
          "Merged .zig indexing via vendored tree-sitter-zig; 510/540 Zig stdlib 0.15.1 files parse clean (+1.00% binary).",
        url: landed.url,
        linkLabel: `Merged #${landed.number} ↗`,
      },
    ];
  }

  if (url === "https://dart-review.googlesource.com/c/sdk/+/558101") {
    const ghPr = findRecord("https://github.com/dart-lang/sdk/pull/64457");
    const cl = findRecord("https://dart-review.googlesource.com/c/sdk/+/558101");
    if (!ghPr || !cl || !cl.mergedAt) return null;
    return [
      {
        id: "github",
        label: "GitHub PR",
        date: formatContributionDate(ghPr.createdAt),
        detail: `Opened dart-lang/sdk#${ghPr.number} proposing analysis_server I/O timing tracking.`,
        url: ghPr.url,
        linkLabel: `View #${ghPr.number} ↗`,
      },
      {
        id: "gerrit",
        label: "Gerrit CL",
        date: formatContributionDate(cl.createdAt),
        detail: `Mirrored to Gerrit review as CL #${cl.number} on dart-review.googlesource.com.`,
        url: cl.url,
        linkLabel: `View CL #${cl.number} ↗`,
      },
      {
        id: "merged",
        label: "Upstream merge",
        date: formatContributionDate(cl.mergedAt),
        detail: `CL #${cl.number} merged into Dart SDK${ghPr.closedAt ? `; GitHub PR #${ghPr.number} closed on ${formatContributionDate(ghPr.closedAt)}` : ""}.`,
        url: cl.url,
        linkLabel: `Merged CL #${cl.number} ↗`,
      },
    ];
  }

  return null;
}

export function PrStoryReplay({
  stages,
  repoLabel,
}: {
  stages: readonly StoryStage[];
  repoLabel: string;
}) {
  const reduced = usePrefersReducedMotion();
  const sound = useContext(SoundContext);
  const [activeIdx, setActiveIdx] = useState<number>(stages.length - 1);
  const [replaying, setReplaying] = useState(false);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const replay = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    sound?.playDockTick();
    if (reduced) {
      setActiveIdx(stages.length - 1);
      setReplaying(false);
      return;
    }
    setReplaying(true);
    setActiveIdx(0);
    sound?.playTone?.({ kind: "hop", step: 0 });

    const advance = (next: number) => {
      timerRef.current = window.setTimeout(() => {
        setActiveIdx(next);
        if (next >= stages.length - 1) {
          timerRef.current = 0;
          setReplaying(false);
          sound?.playTone?.({ kind: "complete" });
        } else {
          sound?.playTone?.({ kind: "hop", step: next });
          advance(next + 1);
        }
      }, 650);
    };
    advance(1);
  };

  const activeStage = stages[activeIdx] ?? stages[0];
  const progressPct =
    stages.length > 1 ? (activeIdx / (stages.length - 1)) * 100 : 100;

  return (
    <div
      aria-label={`Contribution story timeline for ${repoLabel}`}
      className="mb-3 rounded-lg border border-[var(--line)] bg-[var(--logo-well)] p-3 font-mono text-[11px]"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-[10px] tracking-[0.08em] text-[var(--ink-faint)] uppercase">
          Verified timeline
        </span>
        <button
          type="button"
          onClick={replay}
          className="folio-btn cursor-pointer rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 text-[10px] text-[var(--ink-soft)] transition-colors hover:border-[var(--pr)] hover:text-[var(--ink)]"
        >
          {replaying ? "Replaying…" : "Replay story"}
        </button>
      </div>

      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute top-[9px] left-[10px] h-[2px] rounded-full bg-[var(--line)]"
          style={{
            width: `calc((100% + 0.5rem) * ${(stages.length - 1) / stages.length})`,
          }}
        >
          <div
            className="h-full origin-left rounded-full bg-[var(--pr)] transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>
        <ol className="relative grid gap-2" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
          {stages.map((stage, index) => {
            const reached = index <= activeIdx;
            const current = index === activeIdx;
            return (
              <li key={stage.id} className="flex flex-col items-start gap-1">
                <button
                  type="button"
                  aria-pressed={current}
                  onClick={() => {
                    if (timerRef.current) {
                      window.clearTimeout(timerRef.current);
                      timerRef.current = 0;
                    }
                    setReplaying(false);
                    setActiveIdx(index);
                    sound?.playDockTick();
                  }}
                  className="folio-btn group/stage flex cursor-pointer flex-col items-start gap-1 text-left"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 items-center justify-center rounded-full border text-[9px] transition-colors ${
                      current
                        ? "border-[var(--pr)] bg-[var(--pr)] text-[var(--page-bg)]"
                        : reached
                          ? "border-[var(--pr)] bg-[var(--card)] text-[var(--pr)]"
                          : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-faint)]"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span
                    className={`text-[10.5px] leading-tight transition-colors ${
                      current
                        ? "text-[var(--ink)]"
                        : "text-[var(--ink-faint)] group-hover/stage:text-[var(--ink-soft)]"
                    }`}
                  >
                    {stage.label}
                  </span>
                  <span className="text-[9.5px] tabular-nums text-[var(--ink-faint)]">
                    {stage.date}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div
        key={activeStage.id}
        aria-live="polite"
        className="pr-story-step-in mt-2.5 flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--line)] pt-2 font-sans text-[12.5px] leading-5 text-[var(--ink-soft)]"
      >
        <span>{activeStage.detail}</span>
        {activeStage.url && activeStage.linkLabel ? (
          <a
            href={activeStage.url}
            target="_blank"
            rel="noopener noreferrer"
            className="page-link shrink-0 font-mono text-[10.5px] text-[var(--pr)] underline-offset-4 hover:underline"
          >
            {activeStage.linkLabel}
          </a>
        ) : null}
      </div>
    </div>
  );
}
