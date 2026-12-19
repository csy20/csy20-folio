import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  mergedContributionRepositories,
  mergedContributions,
} from "@/data/contributions";
import { ContributionExplorer } from "./ContributionExplorer";

describe("ContributionExplorer", () => {
  it("renders All and every deduplicated upstream repository as equal-weight filter pills", () => {
    render(<ContributionExplorer />);

    const group = screen.getByRole("group", {
      name: "Filter pull requests by repository",
    });
    const buttons = within(group).getAllByRole("button");
    const countFor = (repo: string) =>
      mergedContributionRepositories.find((item) => item.repository === repo)
        ?.merged;

    expect(buttons).toHaveLength(1 + mergedContributionRepositories.length);
    expect(buttons[0]).toHaveTextContent(`All${mergedContributions.length}`);
    expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
    expect(buttons[1]).toHaveTextContent(
      `semantica-agi/semantica${countFor("semantica-agi/semantica")}`,
    );
    expect(buttons[2]).toHaveTextContent(
      `dart-lang/sdk${countFor("dart-lang/sdk")}`,
    );
    expect(buttons[3]).toHaveTextContent(
      `NVIDIA/aicr${countFor("NVIDIA/aicr")}`,
    );
    expect(
      screen.queryByRole("button", { name: /xevrion\/breakscale/i }),
    ).not.toBeInTheDocument();
  });

  it("filters merged pull requests by repository and resets cleanly", () => {
    render(<ContributionExplorer />);
    const showAllText = `Show all ${mergedContributions.length}`;

    expect(screen.getByText(showAllText)).toBeInTheDocument();
    expect(
      screen.getByText("feat: add --require-evidence for recipe resolution"),
    ).toBeInTheDocument();

    const cogneePill = screen.getByRole("button", {
      name: /topoteretes\/cognee/i,
    });
    fireEvent.click(cogneePill);

    expect(cogneePill).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(showAllText)).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "fix(ingestion): keep WHERE clause for schema-qualified SQL tables",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /topoteretes\/cognee ↗/i }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining(
        "https://github.com/topoteretes/cognee/pulls?q=",
      ),
    );

    // Clicking the active pill toggles back to All
    fireEvent.click(cogneePill);
    expect(cogneePill).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(showAllText)).toBeInTheDocument();
  });

  it("links Dart SDK contributions to Gerrit review", () => {
    render(<ContributionExplorer />);

    const dartPill = screen.getByRole("button", {
      name: /dart-lang\/sdk/i,
    });
    fireEvent.click(dartPill);

    expect(
      screen.getByText("[analysis_server] Fix named initializing formals"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "[analysis_server] Track resource provider I/O timings since startup",
      ),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("link", { name: "View change on Gerrit", hidden: true })
        .map((link) => link.getAttribute("href")),
    ).toEqual(
      expect.arrayContaining([
        "https://dart-review.googlesource.com/c/sdk/+/575740",
        "https://dart-review.googlesource.com/c/sdk/+/558101",
      ]),
    );
    expect(
      screen.getByText(
        "[analysis_server] Add a fix for use_is_even_rather_than_modulo",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "[analysis_server] Test highlighting of directives in part files",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /dart-lang\/sdk ↗/i }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("https://dart-review.googlesource.com/"),
    );
  });

  it("displays merge velocity distribution and expands deep-linked PR hashes", () => {
    window.history.replaceState(null, "", "#pr-dart-lang-sdk-558101");
    render(<ContributionExplorer />);

    expect(
      screen.getByLabelText("Pull request merge turnaround distribution"),
    ).toHaveTextContent(/Merge velocity/i);

    const details = document.getElementById(
      "pr-dart-lang-sdk-558101",
    ) as HTMLDetailsElement | null;
    expect(details?.open).toBe(true);
    window.history.replaceState(null, "", window.location.pathname);
  });

  it("switches to Graph constellation view and filters when clicking a repository node", () => {
    render(<ContributionExplorer />);

    fireEvent.click(screen.getByRole("button", { name: "Graph" }));
    expect(
      screen.getByRole("figure", { name: "Upstream repositories constellation graph" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Filter by NVIDIA\/aicr/i }),
    );
    expect(
      screen.getByRole("link", { name: /NVIDIA\/aicr ↗/i }),
    ).toBeInTheDocument();
  });

  it("features ripwire#1070 with provenance context and clears active filters on PR hash jumps", () => {
    render(<ContributionExplorer />);

    expect(
      screen.getByRole("button", { name: /redhat-et\/ripwire/i }),
    ).toHaveTextContent("redhat-et/ripwire2");
    expect(
      screen.getByText(
        "feat(zig): Zig language support, Step 1 (from #1058 by @csy20)",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Landed #1058/i)).toBeInTheDocument();

    const cogneePill = screen.getByRole("button", {
      name: /topoteretes\/cognee/i,
    });
    fireEvent.click(cogneePill);
    expect(cogneePill).toHaveAttribute("aria-pressed", "true");

    window.history.replaceState(null, "", "#pr-redhat-et-ripwire-1070");
    fireEvent(window, new Event("hashchange"));

    const target = document.getElementById(
      "pr-redhat-et-ripwire-1070",
    ) as HTMLDetailsElement | null;
    expect(target?.open).toBe(true);
    expect(cogneePill).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(cogneePill);
    expect(cogneePill).toHaveAttribute("aria-pressed", "true");
    window.history.replaceState(null, "", window.location.pathname);
  });

  it("filters merged PRs by search query and renders the monthly merge sparkline", () => {
    render(<ContributionExplorer />);

    expect(
      screen.getByRole("img", { name: "Monthly merge cadence" }),
    ).toBeInTheDocument();

    const search = screen.getByRole("searchbox", {
      name: "Filter pull requests",
    });
    fireEvent.change(search, { target: { value: "zig" } });

    expect(
      screen.getByText(
        "feat(zig): Zig language support, Step 1 (from #1058 by @csy20)",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("feat: add --require-evidence for recipe resolution"),
    ).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "zzzz-no-match" } });
    expect(screen.getByText(/No merged PRs match/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Clear search" })[1]);
    expect(
      screen.getByText("feat: add --require-evidence for recipe resolution"),
    ).toBeInTheDocument();
  });
});
