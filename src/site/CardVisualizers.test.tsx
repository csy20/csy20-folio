import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BytewiseCacheStrip, NenEnvelopeMeter } from "./CardVisualizers";

describe("CardVisualizers", () => {
  it("toggles Nen track envelope preview between calm and playing states", () => {
    render(<NenEnvelopeMeter />);

    const toggle = screen.getByRole("button", {
      name: "Play track envelope preview",
    });
    expect(toggle).toHaveTextContent("Play");

    fireEvent.click(toggle);
    expect(
      screen.getByRole("button", { name: "Pause track envelope preview" }),
    ).toHaveTextContent("Pause");
    expect(screen.getByText("envelope · playing")).toBeInTheDocument();
  });

  it("toggles Bytewise offline cache readout between RAM and Drift/SQLite", () => {
    render(<BytewiseCacheStrip />);

    const toggle = screen.getByRole("button", {
      name: "Toggle offline cache read layer",
    });
    expect(toggle).toHaveTextContent("hot · offline");

    fireEvent.click(toggle);
    expect(toggle).toHaveTextContent("drift · persisted");
  });

  it("steps through the miniature Bytewise binary search demo until target is found", () => {
    render(<BytewiseCacheStrip />);

    fireEvent.click(screen.getByRole("button", { name: "Toggle binary search DSA demo" }));
    expect(screen.getByLabelText("Interactive binary search visualizer")).toBeInTheDocument();

    const stepBtn = screen.getByRole("button", { name: "Step" });
    fireEvent.click(stepBtn); // mid=3 (25 < 47) -> low=4
    fireEvent.click(stepBtn); // mid=5 (47 == 47) -> found
    expect(screen.getByText(/found \[5\] · 2 steps/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replay" })).toBeInTheDocument();
  });

  it("supports Nen waveform seeking, zoom, and A/B loop markers", () => {
    render(<NenEnvelopeMeter />);

    const zoomBtn = screen.getByRole("button", { name: "Zoom waveform to 2×" });
    fireEvent.click(zoomBtn);
    expect(zoomBtn).toHaveAttribute("aria-pressed", "true");

    const loopBtn = screen.getByRole("button", { name: "Set A loop marker" });
    fireEvent.click(loopBtn);
    expect(screen.getByRole("button", { name: "Set B loop marker" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Set B loop marker" }));
    expect(screen.getByRole("button", { name: "Clear A/B loop" })).toBeInTheDocument();
  });
});
