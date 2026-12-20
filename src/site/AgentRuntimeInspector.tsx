"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { SoundContext } from "@/dock/useSound";
import { usePrefersReducedMotion } from "./motion";

type RuntimePhase = "clean" | "stale" | "reindexing" | "fresh";

type GraphFile = {
  path: string;
  symbols: number;
  symbolDelta: number;
  tokenDelta: number;
  diffStat: string;
  diffLines: readonly { kind: "ctx" | "del" | "add"; text: string }[];
  staleSymbol: string;
};

const BASE_TOKENS = 1180;
const TOKEN_BUDGET = 4000;

const graphFiles: readonly GraphFile[] = [
  {
    path: "agent-mcp/tools.rs",
    symbols: 18,
    symbolDelta: 1,
    tokenDelta: 48,
    diffStat: "+9 -2",
    staleSymbol: "handle_get_context()",
    diffLines: [
      { kind: "ctx", text: "fn handle_get_context(req: ContextReq) -> Result<Pack> {" },
      { kind: "del", text: "-  let limit = req.max_tokens.unwrap_or(2048);" },
      { kind: "add", text: "+  let limit = req.max_tokens.unwrap_or(4000).min(4000);" },
      { kind: "add", text: "+  check_git_staleness(&req.workspace)?;" },
    ],
  },
  {
    path: "agent-memory/stale.rs",
    symbols: 11,
    symbolDelta: 1,
    tokenDelta: 35,
    diffStat: "+14 -3",
    staleSymbol: "is_entry_stale()",
    diffLines: [
      { kind: "ctx", text: "pub fn is_entry_stale(entry: &Fact, diff: &GitDiff) -> bool {" },
      { kind: "del", text: "-  diff.changed_files.contains(&entry.file)" },
      { kind: "add", text: "+  diff.changed_files.contains(&entry.file)" },
      { kind: "add", text: "+    || entry.mtime < diff.head_commit_ts" },
    ],
  },
  {
    path: "agent-context/rank.rs",
    symbols: 14,
    symbolDelta: 1,
    tokenDelta: 24,
    diffStat: "+7 -1",
    staleSymbol: "score_symbol()",
    diffLines: [
      { kind: "ctx", text: "pub fn score_symbol(sym: &Symbol, query: &Query) -> f32 {" },
      { kind: "del", text: "-  sym.fts_rank" },
      { kind: "add", text: "+  sym.fts_rank + if sym.has_test { 0.35 } else { 0.0 }" },
    ],
  },
];

export function AgentRuntimeInspector() {
  const reduced = usePrefersReducedMotion();
  const sound = useContext(SoundContext);
  const playTickRef = useRef(sound?.playDockTick);
  const playToneRef = useRef(sound?.playTone);
  useEffect(() => {
    playTickRef.current = sound?.playDockTick;
    playToneRef.current = sound?.playTone;
  }, [sound?.playDockTick, sound?.playTone]);

  const [selectedIndex, setSelectedIndex] = useState(1); // agent-memory/stale.rs default
  const [phase, setPhase] = useState<RuntimePhase>("clean");
  const timerRef = useRef<number>(0);

  const selectedFile = graphFiles[selectedIndex] ?? graphFiles[1];

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
  }, []);

  const triggerStaleEdit = useCallback(() => {
    clearTimer();
    if (playToneRef.current) playToneRef.current({ kind: "stale" });
    else playTickRef.current?.();
    setPhase("stale");
  }, [clearTimer]);

  const runIncrementalIndex = useCallback(() => {
    clearTimer();
    playTickRef.current?.();
    if (reduced) {
      if (playToneRef.current) playToneRef.current({ kind: "fresh" });
      setPhase("fresh");
      return;
    }
    setPhase("reindexing");
    timerRef.current = window.setTimeout(() => {
      timerRef.current = 0;
      setPhase("fresh");
      if (playToneRef.current) playToneRef.current({ kind: "fresh" });
      else playTickRef.current?.();
    }, 340);
  }, [clearTimer, reduced]);

  const reset = useCallback(() => {
    clearTimer();
    playTickRef.current?.();
    setPhase("clean");
  }, [clearTimer]);

  const selectFile = useCallback(
    (index: number) => {
      if (index === selectedIndex && phase === "clean") return;
      clearTimer();
      playTickRef.current?.();
      setSelectedIndex(index);
      if (phase !== "clean") setPhase("clean");
    },
    [clearTimer, phase, selectedIndex],
  );

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const statusLine =
    phase === "clean"
      ? "HEAD synced · 0 dirty files · SQLite + FTS5 graph warm"
      : phase === "stale"
        ? `git diff → 1 dirty file · staleness gate holds cached facts (${selectedFile.staleSymbol})`
        : phase === "reindexing"
          ? `tree-sitter parsing ${selectedFile.path} only…`
          : "MCP get_context → fresh · 1/3 files re-parsed · 2 cached · 0 cloud calls";

  const activeTokens =
    phase === "stale"
      ? BASE_TOKENS - 140
      : phase === "fresh"
        ? BASE_TOKENS + selectedFile.tokenDelta
        : BASE_TOKENS;
  const tokenCount = activeTokens.toLocaleString("en-US");
  const tokenBudgetPct = (activeTokens / TOKEN_BUDGET) * 100;

  return (
    <figure
      className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--logo-well)] p-3"
      aria-label="02 agent runtime git-aware staleness inspector"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
              phase === "stale"
                ? "bg-[var(--pr)]"
                : phase === "reindexing"
                  ? "animate-ping bg-[var(--accent)]"
                  : "bg-[var(--accent)]"
            }`}
          />
          <span className="truncate text-[var(--ink)]">02-agentd</span>
          <span className="hidden text-[var(--ink-faint)] sm:inline">
            · illustrative simulation · 8 grammars
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {phase === "clean" || phase === "fresh" ? (
            <>
              <button
                type="button"
                onClick={triggerStaleEdit}
                className="folio-btn cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--ink-soft)] transition-colors hover:border-[var(--pr)] hover:text-[var(--ink)]"
              >
                {phase === "fresh" ? "Replay edit" : "Simulate git edit"}
              </button>
              {phase === "fresh" ? (
                <button
                  type="button"
                  onClick={reset}
                  className="folio-btn cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--ink-faint)] transition-colors hover:text-[var(--ink)]"
                >
                  Reset
                </button>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={phase === "reindexing"}
                onClick={runIncrementalIndex}
                className="folio-btn cursor-pointer rounded-lg border border-[color-mix(in_srgb,var(--accent)_55%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] px-2 py-1 text-[11px] text-[var(--ink)] transition-colors hover:border-[var(--accent)] disabled:opacity-60"
              >
                {phase === "reindexing" ? "Parsing…" : "Re-parse & serve"}
              </button>
              <button
                type="button"
                onClick={reset}
                className="folio-btn cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--ink-faint)] transition-colors hover:text-[var(--ink)]"
              >
                Reset
              </button>
            </>
          )}
        </div>
      </div>

      <ul
        aria-label="Tracked workspace symbol graph"
        className="grid gap-1.5 font-mono text-[11px] sm:grid-cols-3"
      >
        {graphFiles.map((file, index) => {
          const isTarget = index === selectedIndex;
          const isStale = isTarget && phase === "stale";
          const isParsing = isTarget && phase === "reindexing";
          const isUpdated = isTarget && phase === "fresh";
          const isSkipped = !isTarget && (phase === "reindexing" || phase === "fresh");
          const stateBadge = isStale
            ? `stale ${file.diffStat}`
            : isParsing
              ? "parsing"
              : isUpdated
                ? "re-parsed"
                : isSkipped
                  ? "cached (skip)"
                  : "cached";

          return (
            <li key={file.path}>
              <button
                type="button"
                aria-pressed={isTarget}
                aria-label={`Select ${file.path} for edit simulation`}
                onClick={() => selectFile(index)}
                className={`folio-btn relative flex w-full cursor-pointer flex-col justify-between overflow-hidden rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  isStale
                    ? "border-[color-mix(in_srgb,var(--pr)_65%,var(--line))] bg-[color-mix(in_srgb,var(--pr)_10%,var(--card))]"
                    : isParsing
                      ? "runtime-scanline border-[color-mix(in_srgb,var(--accent)_65%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_12%,var(--card))]"
                      : isUpdated
                        ? "border-[color-mix(in_srgb,var(--accent)_55%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))]"
                        : isTarget
                          ? "border-[color-mix(in_srgb,var(--ink)_28%,var(--line))] bg-[var(--card)]"
                          : "border-[var(--line)] bg-[var(--card)] opacity-85 hover:opacity-100"
                }`}
              >
                <span className="truncate text-[var(--ink)]">{file.path}</span>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                  <span className="tabular-nums text-[var(--ink-faint)]">
                    {isUpdated ? file.symbols + file.symbolDelta : file.symbols} sym
                  </span>
                  <span
                    className={
                      isStale
                        ? "text-[var(--pr)]"
                        : isParsing || isUpdated
                          ? "text-[var(--accent)]"
                          : "text-[var(--ink-faint)]"
                    }
                  >
                    {stateBadge}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {phase !== "clean" ? (
        <div
          aria-label={`Illustrative diff for ${selectedFile.path}`}
          className="panel-reveal mt-2 overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-2 font-mono text-[10px] leading-4"
        >
          <div className="mb-1 flex items-center justify-between gap-2 text-[9.5px] tracking-[0.06em] text-[var(--ink-faint)] uppercase">
            <span>Illustrative diff · {selectedFile.path}</span>
            <span className={phase === "stale" ? "text-[var(--pr)]" : "text-[var(--accent)]"}>
              {phase === "stale"
                ? `stale symbol: ${selectedFile.staleSymbol}`
                : phase === "reindexing"
                  ? "tree-sitter AST update"
                  : `parsed +${selectedFile.symbolDelta} symbol`}
            </span>
          </div>
          {selectedFile.diffLines.map((line, i) => (
            <div
              key={i}
              className={`whitespace-pre rounded px-1 ${
                line.kind === "del"
                  ? "bg-[color-mix(in_srgb,var(--pr)_10%,transparent)] text-[var(--pr)]"
                  : line.kind === "add"
                    ? "bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]"
                    : "text-[var(--ink-faint)]"
              }`}
            >
              {line.text}
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2 font-mono text-[10.5px] text-[var(--ink-faint)]">
        <span aria-live="polite" className="text-[var(--ink-soft)]">
          {statusLine}
        </span>
        <span className="inline-flex items-center gap-2 tabular-nums">
          <span
            aria-hidden="true"
            className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[var(--card)] sm:inline-block"
          >
            <span
              className={`block h-full rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                phase === "stale" ? "bg-[var(--pr)]" : "bg-[var(--accent)]"
              }`}
              style={{ width: `${tokenBudgetPct}%` }}
            />
          </span>
          <span>budget {tokenCount} / 4,000 tok</span>
        </span>
      </div>
    </figure>
  );
}
