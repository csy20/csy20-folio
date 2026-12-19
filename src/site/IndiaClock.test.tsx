import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IndiaClock } from "./IndiaClock";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("IndiaClock", () => {
  it("shows Asia/Kolkata time with seconds", () => {
    // 10:00:42 UTC is 15:30:42 in India (UTC+5:30).
    vi.setSystemTime(new Date("2026-10-30T10:00:42Z"));
    render(<IndiaClock />);

    const clock = screen.getByLabelText("15:30 India Standard Time");
    expect(clock).toHaveTextContent("15:30:42");
    expect(clock).toHaveTextContent("IST");
  });

  it("ticks forward each second", () => {
    vi.setSystemTime(new Date("2026-10-30T10:00:42Z"));
    render(<IndiaClock />);

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getByRole("time")).toHaveTextContent("15:30:43");
  });

  it("opens the IST timezone overlap popover when clicked", () => {
    vi.setSystemTime(new Date("2026-10-30T10:00:42Z"));
    render(<IndiaClock />);

    fireEvent.click(
      screen.getByRole("button", { name: "Inspect IST timezone overlap" }),
    );
    const region = screen.getByRole("region", { name: "IST timezone overlap" });
    expect(region).toHaveTextContent("UTC+5:30");
    expect(region).toHaveTextContent("Core 09–19h");
    expect(region).toHaveTextContent("Bhilai (IST)");
    expect(region).toHaveTextContent("Your clock");

    const scrubber = screen.getByRole("slider", {
      name: "Scrub 24-hour timezone overlap",
    });
    fireEvent.change(scrubber, { target: { value: "120" } }); // 02:00 IST
    expect(region).toHaveTextContent("02:00");
    expect(region).toHaveTextContent("off hours");

    fireEvent.change(scrubber, { target: { value: "720" } }); // 12:00 IST
    expect(region).toHaveTextContent("12:00");
    expect(region).toHaveTextContent("overlap");
  });

  it("opens on mouse hover, stays open when pinned by click, and closes after leaving", () => {
    vi.setSystemTime(new Date("2026-10-30T10:00:42Z"));
    render(<IndiaClock />);

    const button = screen.getByRole("button", {
      name: "Inspect IST timezone overlap",
    });
    const wrapper = button.parentElement!;

    fireEvent.pointerEnter(wrapper, { pointerType: "mouse" });
    expect(
      screen.getByRole("region", { name: "IST timezone overlap" }),
    ).toBeInTheDocument();

    // Clicking after hover pins it open instead of closing it immediately.
    fireEvent.click(button);
    fireEvent.pointerLeave(wrapper, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(
      screen.getByRole("region", { name: "IST timezone overlap" }),
    ).toBeInTheDocument();

    // Clicking again unpins and closes it.
    fireEvent.click(button);
    expect(
      screen.queryByRole("region", { name: "IST timezone overlap" }),
    ).not.toBeInTheDocument();

    // Unpinned hover closes cleanly after the grace delay.
    fireEvent.pointerEnter(wrapper, { pointerType: "mouse" });
    expect(
      screen.getByRole("region", { name: "IST timezone overlap" }),
    ).toBeInTheDocument();
    fireEvent.pointerLeave(wrapper, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(
      screen.queryByRole("region", { name: "IST timezone overlap" }),
    ).not.toBeInTheDocument();
  });

  it("switches comparison presets inside the timezone popover", () => {
    vi.setSystemTime(new Date("2026-10-30T10:00:42Z"));
    render(<IndiaClock />);

    fireEvent.click(
      screen.getByRole("button", { name: "Inspect IST timezone overlap" }),
    );
    const presetGroup = screen.getByRole("group", {
      name: "Compare timezone presets",
    });
    expect(presetGroup).toBeInTheDocument();

    const tyPreset = screen.getByRole("button", { name: "TYO" });
    fireEvent.click(tyPreset);
    expect(tyPreset).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("region", { name: "IST timezone overlap" }),
    ).toHaveTextContent(/Bhilai is 3\.5h behind TYO/i);
  });
});
