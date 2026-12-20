import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArchitectureDiagram } from "./ArchitectureDiagram";

afterEach(() => {
  vi.useRealTimers();
});

describe("ArchitectureDiagram", () => {
  it("renders selectable nodes and replays execution flow across stages", () => {
    vi.useFakeTimers();
    render(
      <ArchitectureDiagram
        title="Speech Relay"
        flow={["Mic", "VAD", "ASR"]}
      />,
    );

    expect(screen.getByRole("button", { name: "Stage 1: Mic" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: "Stage 2: VAD" }));
    expect(screen.getByRole("button", { name: "Stage 2: VAD" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText(/Stage 2 of 3/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Replay flow" }));
    expect(screen.getByRole("button", { name: "Tracing…" })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("button", { name: "Replay flow" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stage 3: ASR" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
