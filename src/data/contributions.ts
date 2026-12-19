import snapshot from "./contributions.generated.json";

export type ContributionStatus = "merged" | "open" | "closed";

export type Contribution = {
  repository: string;
  number: number;
  title: string;
  url: string;
  status: ContributionStatus;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  mergedAt: string | null;
};

export function getContributionDomId(
  record: Pick<Contribution, "repository" | "number">,
) {
  return `pr-${record.repository.replace(/[^a-zA-Z0-9_-]/g, "-")}-${record.number}`;
}

export function isGerritContribution(
  record: Pick<Contribution, "url">,
): boolean {
  return record.url.startsWith("https://dart-review.googlesource.com/");
}

export function getRepositoryContributionsUrl(
  repository: string,
  githubUsername: string,
): string {
  if (repository === "dart-lang/sdk") {
    return "https://dart-review.googlesource.com/q/project:sdk+owner:csy24022004%40gmail.com+status:merged";
  }
  return `https://github.com/${repository}/pulls?q=${encodeURIComponent(
    `is:pr author:${githubUsername} is:merged`,
  )}`;
}

export type ContributionSummary = {
  total: number;
  merged: number;
  open: number;
  closed: number;
  repositories: number;
};

// Keep curation separate from generated data so refreshes preserve it.
// Non-engineering submissions and duplicate repo-transfer records remain in the snapshot, outside the technical view.
export const curatedContributionExclusions: Readonly<Record<string, string>> = {
  "https://github.com/notparth2005/walli/pull/1":
    "Wallpaper asset submission; this section focuses on engineering contributions.",
  "https://github.com/xevrion/breakscale/pull/74":
    "Duplicate record from repository transfer to workersio/breakscale.",
};

// Provenance notes for maintainer-landed PRs whose author field differs from @csy20.
export const curatedContributionNotes: Readonly<Record<string, string>> = {
  "https://github.com/redhat-et/ripwire/pull/1070":
    "Landed #1058 (opened 15 Dec 2026) with @csy20's two commits preserved and maintainer review fixes. Adds .zig indexing via vendored tree-sitter-zig; 510/540 Zig stdlib 0.15.1 files parse clean (+1.00% binary).",
};

export function getContributionStatus(record: {
  state: string;
  mergedAt: string | null;
}): ContributionStatus {
  if (record.mergedAt) return "merged";
  return record.state === "open" ? "open" : "closed";
}

export function summarizeContributions(
  records: readonly Contribution[],
): ContributionSummary {
  return {
    total: records.length,
    merged: records.filter((record) => record.status === "merged").length,
    open: records.filter((record) => record.status === "open").length,
    closed: records.filter((record) => record.status === "closed").length,
    repositories: new Set(records.map((record) => record.repository)).size,
  };
}

export const contributionSnapshot = {
  generatedAt: snapshot.generatedAt,
  sourceHref: snapshot.sourceHref,
  sourceUrl: snapshot.sourceUrl,
  coverage: snapshot.coverage,
  complete: snapshot.complete,
  total: snapshot.total,
};

export const contributions: readonly Contribution[] = snapshot.records
  .filter((record) => !(record.url in curatedContributionExclusions))
  .map((record) => ({ ...record, status: getContributionStatus(record) }))
  .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export const contributionSummary = summarizeContributions(contributions);

function groupContributionRepositories(records: readonly Contribution[]) {
  return [...new Set(records.map((record) => record.repository))]
    .map((repository) => ({
      repository,
      ...summarizeContributions(
        records.filter((record) => record.repository === repository),
      ),
    }))
    .sort(
      (a, b) => b.total - a.total || a.repository.localeCompare(b.repository),
    );
}

export const contributionRepositories =
  groupContributionRepositories(contributions);

// Present merged evidence while preserving all statuses in the source dataset.
export const mergedContributions = contributions.filter(
  (record) => record.status === "merged",
);
export const mergedContributionSummary =
  summarizeContributions(mergedContributions);
export const mergedContributionRepositories =
  groupContributionRepositories(mergedContributions);

export function getContributionDate(record: Contribution): string {
  return record.mergedAt ?? record.closedAt ?? record.createdAt;
}

export function formatContributionDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export const contributionSnapshotDate = formatContributionDate(
  contributionSnapshot.generatedAt,
);

export const contributionSnapshotYear = new Date(
  contributionSnapshot.generatedAt,
).getUTCFullYear();

export function describeContributionTimeline(
  record: Pick<Contribution, "createdAt" | "mergedAt">,
): { opened: string; merged: string | null; daysToMerge: number | null } {
  const opened = formatContributionDate(record.createdAt);
  if (!record.mergedAt) return { opened, merged: null, daysToMerge: null };
  const elapsed = Date.parse(record.mergedAt) - Date.parse(record.createdAt);
  return {
    opened,
    merged: formatContributionDate(record.mergedAt),
    daysToMerge: Math.max(0, Math.floor(elapsed / 86_400_000)),
  };
}

export type MergeTurnaroundSummary = {
  total: number;
  sameDay: number;
  withinWeek: number;
  longer: number;
};

export function summarizeMergeTurnaround(
  records: readonly Pick<Contribution, "createdAt" | "mergedAt">[],
): MergeTurnaroundSummary {
  let sameDay = 0;
  let withinWeek = 0;
  let longer = 0;

  for (const record of records) {
    const { daysToMerge } = describeContributionTimeline(record);
    if (daysToMerge === null) continue;
    if (daysToMerge === 0) sameDay += 1;
    else if (daysToMerge <= 7) withinWeek += 1;
    else longer += 1;
  }

  return {
    total: sameDay + withinWeek + longer,
    sameDay,
    withinWeek,
    longer,
  };
}

export const mergedTurnaroundSummary =
  summarizeMergeTurnaround(mergedContributions);

const istIsoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function getContributionIstDate(value: string): string {
  return istIsoDateFormatter.format(new Date(value));
}

export const mergedContributionsByDate: ReadonlyMap<
  string,
  readonly Contribution[]
> = (() => {
  const byDate = new Map<string, Contribution[]>();
  for (const record of mergedContributions) {
    if (!record.mergedAt) continue;
    const dateKey = getContributionIstDate(record.mergedAt);
    const bucket = byDate.get(dateKey);
    if (bucket) bucket.push(record);
    else byDate.set(dateKey, [record]);
  }
  return byDate;
})();
