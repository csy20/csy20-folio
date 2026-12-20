import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { currentlyBuilding } from "@/data/currentlyBuilding";
import { CurrentlyBuilding } from "./CurrentlyBuilding";

describe("CurrentlyBuilding", () => {
  it("renders nothing when the configuration flag is disabled", () => {
    expect(currentlyBuilding.enabled).toBe(false);
    const { container } = render(<CurrentlyBuilding config={currentlyBuilding} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a compact toggle and expands approved public info when enabled", () => {
    render(
      <CurrentlyBuilding
        config={{
          enabled: true,
          name: "Demo",
          summary: "Public build summary.",
          milestone: "Alpha",
          architecture: "Local-first pipeline.",
          recentProgress: ["Shipped parser"],
          links: [{ label: "Docs", href: "https://example.com" }],
          benchmarks: [{ label: "Latency", value: "12 ms" }],
        }}
      />,
    );

    const toggle = screen.getByRole("button", { name: "Currently building Demo" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Public build summary.")).toBeInTheDocument();
    expect(screen.getByText("Shipped parser")).toBeInTheDocument();
    expect(screen.getByText("12 ms")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
});
