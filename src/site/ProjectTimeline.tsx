import { speechRelayMetrics, type EngineeringNoteId } from "@/data/siteContent";

type Milestone = {
  phase: string;
  title: string;
  detail: string;
};

/**
 * Verified project milestones derived strictly from existing repository copy.
 * No invented dates, releases, or commit hashes.
 */
const projectHistories: Readonly<Record<EngineeringNoteId, readonly Milestone[]>> = {
  "speech-relay": [
    {
      phase: "Baseline",
      title: "Fixed-window flushing",
      detail: `${speechRelayMetrics.vadComparison.fixedWindowMs.toLocaleString("en-US")} ms mean latency in the VAD comparison baseline.`,
    },
    {
      phase: "Optimization",
      title: "Silero-VAD utterance gate",
      detail: `Cut mean wait to ${speechRelayMetrics.vadComparison.vadMs.toLocaleString("en-US")} ms (−${speechRelayMetrics.vadComparison.reductionPercent}%, ${speechRelayMetrics.vadComparison.fixedWindowMs - speechRelayMetrics.vadComparison.vadMs} ms saved).`,
    },
    {
      phase: "Profile",
      title: "Shared-ASR CPU profile",
      detail: `${speechRelayMetrics.profile.meanMs} ms mean / ${speechRelayMetrics.profile.p50Ms} ms p50 across ${speechRelayMetrics.profile.utterances} utterances (separate benchmark).`,
    },
  ],
  "02-os": [
    {
      phase: "Runtime",
      title: "11-crate local workspace",
      detail: "Tree-sitter parsing across 8 grammars, SQLite + FTS5 graph, and ~40 MCP tools over a local Unix socket.",
    },
    {
      phase: "Release",
      title: "Public alpha · v2026.10.01",
      detail: "Bootable GNOME desktop live image with no account or required model API.",
    },
  ],
  bytewise: [
    {
      phase: "Core",
      title: "Offline-first library",
      detail: "Two-tier in-memory hot cache backed by Drift / SQLite across 788+ DSA and system-design lessons.",
    },
    {
      phase: "Published",
      title: "Live on Google Play",
      detail: "Signed Android App Bundle released on Google Play production track.",
    },
  ],
  nen: [
    {
      phase: "Architecture",
      title: "Local file envelope pipeline",
      detail: "Native MediaStore index, ExoPlayer decode, and file-envelope metering without RECORD_AUDIO permission.",
    },
    {
      phase: "Published",
      title: "MIT licensed on Google Play",
      detail: "Public store listing with zero ads, no account, and offline playback only.",
    },
  ],
};

export function ProjectTimeline({ noteId }: { noteId: EngineeringNoteId }) {
  const milestones = projectHistories[noteId];
  if (!milestones || milestones.length === 0) return null;

  return (
    <div id="note-history" className="scroll-mt-20">
      <h2 className="font-mono text-[11px] tracking-[0.08em] text-[var(--ink-faint)] uppercase">
        Evolution &amp; milestones
      </h2>
      <ol className="mt-3 space-y-3 border-l border-[var(--line)] pl-4">
        {milestones.map((item) => (
          <li key={item.title} className="relative">
            <span
              aria-hidden="true"
              className="absolute top-1.5 -left-[21px] h-2 w-2 rounded-full border border-[var(--accent)] bg-[var(--page-bg)]"
            />
            <p className="font-mono text-[10px] tracking-[0.08em] text-[var(--accent)] uppercase">
              {item.phase}
            </p>
            <h3 className="mt-0.5 text-[14px] font-medium tracking-[-0.015em] text-[var(--ink)]">
              {item.title}
            </h3>
            <p className="mt-0.5 text-[13.5px] leading-5 text-[var(--ink-soft)]">
              {item.detail}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
