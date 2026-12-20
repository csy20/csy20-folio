"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { SoundContext } from "@/dock/useSound";
import { usePrefersReducedMotion } from "./motion";

export type ArchitectureDiagramProps = {
  title: string;
  flow: readonly string[];
  notes?: Readonly<Record<string, string>>;
};

export function ArchitectureDiagram({
  title,
  flow,
  notes,
}: ArchitectureDiagramProps) {
  const reduced = usePrefersReducedMotion();
  const sound = useContext(SoundContext);
  const [selected, setSelected] = useState<number>(0);
  const [replaying, setReplaying] = useState(false);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const replay = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    sound?.playDockTick();
    if (reduced) {
      setSelected(flow.length - 1);
      setReplaying(false);
      return;
    }
    setReplaying(true);
    setSelected(0);
    sound?.playTone?.({ kind: "hop", step: 0 });

    const step = (next: number) => {
      timerRef.current = window.setTimeout(() => {
        setSelected(next);
        if (next >= flow.length - 1) {
          timerRef.current = 0;
          setReplaying(false);
          sound?.playTone?.({ kind: "complete" });
        } else {
          sound?.playTone?.({ kind: "hop", step: next });
          step(next + 1);
        }
      }, 420);
    };
    step(1);
  };

  if (flow.length === 0) return null;

  const cols = flow.length <= 5 ? flow.length : 3;
  const rows = Math.ceil(flow.length / cols);
  const nodeW = 148;
  const nodeH = 44;
  const gapX = 34;
  const gapY = 38;
  const padX = 12;
  const padY = 14;
  const viewW = padX * 2 + cols * nodeW + (cols - 1) * gapX;
  const viewH = padY * 2 + rows * nodeH + (rows - 1) * gapY;

  const positions = flow.map((label, index) => {
    const row = Math.floor(index / cols);
    const colInRow = index % cols;
    const x = padX + colInRow * (nodeW + gapX);
    const y = padY + row * (nodeH + gapY);
    return { label, index, x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 };
  });

  const activeStep = flow[selected] ?? flow[0];
  const activeNote =
    notes?.[activeStep] ??
    `Stage ${selected + 1} of ${flow.length}: feeds ${
      selected < flow.length - 1
        ? `"${flow[selected + 1]}" downstream.`
        : "the final output surface."
    }`;

  return (
    <figure
      aria-label={`${title} interactive architecture diagram`}
      className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--card)] p-3.5"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 font-mono text-[10.5px]">
        <span className="text-[var(--ink-faint)]">
          Select a node to inspect dependencies
        </span>
        <button
          type="button"
          onClick={replay}
          className="folio-btn cursor-pointer rounded-md border border-[var(--line)] bg-[var(--logo-well)] px-2 py-0.5 text-[10px] text-[var(--ink-soft)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
        >
          {replaying ? "Tracing…" : "Replay flow"}
        </button>
      </div>

      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label={`${title} data and execution flow`}
      >
        {positions.slice(0, -1).map((from, i) => {
          const to = positions[i + 1];
          if (!to) return null;
          const sameRow = Math.abs(from.y - to.y) < 4;
          const d = sameRow
            ? `M${from.x + nodeW} ${from.cy} L${to.x} ${to.cy}`
            : `M${from.cx} ${from.y + nodeH} L${from.cx} ${from.y + nodeH + gapY / 2} L${to.cx} ${from.y + nodeH + gapY / 2} L${to.cx} ${to.y}`;
          const activeEdge = i < selected || (replaying && i === selected - 1);
          const highlighted = i === selected || i === selected - 1;
          return (
            <path
              key={`${from.label}-${to.label}`}
              d={d}
              fill="none"
              stroke={activeEdge || highlighted ? "var(--accent)" : "var(--line)"}
              strokeWidth={highlighted ? 1.8 : 1.25}
              opacity={selected >= 0 && !activeEdge && !highlighted ? 0.5 : 1}
              className={
                highlighted && !reduced ? "arch-edge-active" : "transition-colors"
              }
            />
          );
        })}

        {positions.map((node) => {
          const isSelected = node.index === selected;
          const isDep = node.index === selected - 1 || node.index === selected + 1;
          const shortLabel =
            node.label.length > 21 ? `${node.label.slice(0, 20)}…` : node.label;
          return (
            <g
              key={node.label}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`Stage ${node.index + 1}: ${node.label}`}
              onClick={() => {
                if (timerRef.current) {
                  window.clearTimeout(timerRef.current);
                  timerRef.current = 0;
                }
                setReplaying(false);
                setSelected(node.index);
                sound?.playDockTick();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setReplaying(false);
                  setSelected(node.index);
                  sound?.playDockTick();
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x={node.x}
                y={node.y}
                width={nodeW}
                height={nodeH}
                rx={9}
                fill={
                  isSelected
                    ? "color-mix(in srgb, var(--accent) 14%, var(--logo-well))"
                    : "var(--logo-well)"
                }
                stroke={
                  isSelected
                    ? "var(--accent)"
                    : isDep
                      ? "color-mix(in srgb, var(--accent) 52%, var(--line))"
                      : "var(--line)"
                }
                strokeWidth={isSelected ? 1.6 : 1}
                className="transition-colors duration-200"
              />
              <text
                x={node.cx}
                y={node.cy - 6}
                textAnchor="middle"
                fill="var(--ink-faint)"
                fontSize="8.5"
                fontFamily="var(--font-geist-mono), monospace"
              >
                {`0${node.index + 1}`}
              </text>
              <text
                x={node.cx}
                y={node.cy + 8}
                textAnchor="middle"
                fill={isSelected ? "var(--ink)" : "var(--ink-soft)"}
                fontSize="9.5"
                fontFamily="var(--font-geist-mono), monospace"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      <p
        aria-live="polite"
        className="mt-2.5 border-t border-[var(--line)] pt-2 font-mono text-[11px] leading-5 text-[var(--ink-soft)]"
      >
        <span className="text-[var(--accent)]">{activeStep}</span>
        {" · "}
        {activeNote}
      </p>
    </figure>
  );
}
