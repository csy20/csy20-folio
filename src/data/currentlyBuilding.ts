export type CurrentlyBuildingLink = {
  label: string;
  href: string;
};

export type CurrentlyBuildingBenchmark = {
  label: string;
  value: string;
};

export type CurrentlyBuildingConfig = {
  enabled: boolean;
  name: string;
  summary: string;
  milestone: string;
  architecture: string;
  recentProgress: readonly string[];
  links: readonly CurrentlyBuildingLink[];
  benchmarks: readonly CurrentlyBuildingBenchmark[];
};

/**
 * Disabled until approved public copy is supplied.
 * Flip `enabled` to `true` and populate strictly public fields to surface the
 * subtle "Currently building" status pill and expandable panel.
 */
export const currentlyBuilding: CurrentlyBuildingConfig = {
  enabled: false,
  name: "Kazu",
  summary: "",
  milestone: "",
  architecture: "",
  recentProgress: [],
  links: [],
  benchmarks: [],
};
