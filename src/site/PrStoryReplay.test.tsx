import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getContributionStory, PrStoryReplay } from "./PrStoryReplay";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("PrStoryReplay", () => {
  it("builds verified timelines only for known multi-stage records", () => {
    const ripwire = getContributionStory("https://github.com/redhat-et/ripwire/pull/1070");
    expect(ripwire).toHaveLength(3);
    expect(ripwire?.[0].detail).toContain("#1058");
    expect(ripwire?.[2].detail).toContain("510/540");

    const dart = getContributionStory("https://dart-review.googlesource.com/c/sdk/+/558101");
    expect(dart).toHaveLength(3);
    expect(dart?.[0].detail).toContain("#64457");

    expect(getContributionStory("https://github.com/example/unknown/pull/1")).toBeNull();
  });

  it("replays stages sequentially and lets visitors inspect any stage directly", () => {
    vi.useFakeTimers();
    const stages = getContributionStory("https://github.com/redhat-et/ripwire/pull/1070")!;
    render(<PrStoryReplay stages={stages} repoLabel="redhat-et/ripwire#1070" />);

    fireEvent.click(screen.getByRole("button", { name: "Replay story" }));
    expect(screen.getByRole("button", { name: "Replaying…" })).toBeInTheDocument();
    expect(screen.getByText(/Opened #1058/)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByText(/Opened #1070 carrying/)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByText(/510\/540 Zig stdlib/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replay story" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Original PR/i }));
    expect(screen.getByText(/Opened #1058/)).toBeInTheDocument();
  });
});
