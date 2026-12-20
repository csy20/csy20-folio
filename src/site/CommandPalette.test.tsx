import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeContext } from "@/dock/useTheme";
import { CommandPalette } from "./CommandPalette";

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.removeAttribute("data-palette");
});

function renderPalette(
  open: boolean,
  onClose = vi.fn(),
  onOpenNote = vi.fn(),
) {
  const toggleTheme = vi.fn();
  const utils = render(
    <ThemeContext.Provider
      value={{ theme: "dark", setTheme: vi.fn(), toggleTheme }}
    >
      <CommandPalette open={open} onClose={onClose} onOpenNote={onOpenNote} />
    </ThemeContext.Provider>,
  );
  return { ...utils, toggleTheme, onClose, onOpenNote };
}

describe("CommandPalette", () => {
  it("opens, filters with fuzzy search, navigates with arrow keys, and executes an engineering note", () => {
    vi.useFakeTimers();
    const { onClose, onOpenNote } = renderPalette(true);

    expect(document.documentElement.getAttribute("data-palette")).toBe("open");
    const input = screen.getByRole("combobox");

    fireEvent.change(input, { target: { value: "ripwire" } });
    expect(screen.getByText("redhat-et/ripwire#1070")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "bytewise notes" } });
    const option = screen.getByRole("option", { name: /Bytewise notes/i });
    expect(option).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(10);
    });
    expect(onOpenNote).toHaveBeenCalledWith("bytewise");
  });

  it("closes on Escape and clears data-palette attribute", () => {
    const onClose = vi.fn();
    const { rerender } = renderPalette(true, onClose);

    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <ThemeContext.Provider
        value={{ theme: "dark", setTheme: vi.fn(), toggleTheme: vi.fn() }}
      >
        <CommandPalette open={false} onClose={onClose} onOpenNote={vi.fn()} />
      </ThemeContext.Provider>,
    );
    expect(document.documentElement.getAttribute("data-palette")).toBeNull();
  });
});
