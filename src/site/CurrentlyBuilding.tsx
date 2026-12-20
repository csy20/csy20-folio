"use client";

import { useContext, useEffect, useId, useState } from "react";
import type { CurrentlyBuildingConfig } from "@/data/currentlyBuilding";
import { SoundContext } from "@/dock/useSound";

export function CurrentlyBuilding({
  config,
}: {
  config: CurrentlyBuildingConfig;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const sound = useContext(SoundContext);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!config.enabled || !config.name.trim()) return null;

  return (
    <div className="mt-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          sound?.playDockTick();
          setOpen((prev) => !prev);
        }}
        className="folio-btn inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-mono text-[11px] text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
      >
        <span
          aria-hidden="true"
          className="status-dot-pulse relative h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
        />
        <span>Currently building {config.name}</span>
      </button>

      {open ? (
        <section
          id={panelId}
          aria-label={`Currently building ${config.name}`}
          className="panel-reveal mt-2.5 max-w-[44ch] rounded-xl border border-[var(--line)] bg-[var(--card)] p-4 text-[13px] leading-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] tracking-[0.08em] text-[var(--accent)] uppercase">
                Active build
              </p>
              <h3 className="mt-0.5 text-[15px] font-medium tracking-[-0.02em] text-[var(--ink)]">
                {config.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={`Close ${config.name} details`}
              className="folio-btn cursor-pointer rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-faint)] hover:text-[var(--ink)]"
            >
              Esc
            </button>
          </div>

          {config.summary ? (
            <p className="mt-2 text-[var(--ink-soft)]">{config.summary}</p>
          ) : null}

          {config.milestone ? (
            <p className="mt-2 font-mono text-[11px] text-[var(--ink-faint)]">
              Milestone: <span className="text-[var(--ink-soft)]">{config.milestone}</span>
            </p>
          ) : null}

          {config.architecture ? (
            <p className="mt-2 text-[12.5px] text-[var(--ink-soft)]">
              {config.architecture}
            </p>
          ) : null}

          {config.recentProgress.length > 0 ? (
            <ul className="mt-2.5 space-y-1 border-t border-[var(--line)] pt-2.5 font-mono text-[11px] text-[var(--ink-soft)]">
              {config.recentProgress.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-[var(--accent)]">
                    ·
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {config.benchmarks.length > 0 ? (
            <dl className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-2.5 font-mono text-[11px]">
              {config.benchmarks.map((item) => (
                <div key={item.label}>
                  <dt className="text-[10px] text-[var(--ink-faint)]">{item.label}</dt>
                  <dd className="tabular-nums text-[var(--ink)]">{item.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {config.links.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-3 border-t border-[var(--line)] pt-2.5 font-mono text-[11px]">
              {config.links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="page-link text-[var(--accent)] underline-offset-4 hover:underline"
                >
                  {link.label} ↗
                </a>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
