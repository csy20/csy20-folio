"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { SocialDock } from "@/dock/SocialDock";
import { SoundToggle } from "@/dock/SoundToggle";
import { SoundContext } from "@/dock/useSound";
import {
  CaseStudyDialog,
  parseNoteHash,
  type EngineeringNoteId,
} from "./CaseStudyDialog";
import { Opening, useHasSeenOpening } from "./Opening";
import { PageTelemetry } from "./PageTelemetry";
import { XRayToggle } from "./XRayMode";
import {
  subscribeNoop,
  useHydrated,
  usePrefersReducedMotion,
} from "./motion";

export const noteHashEvent = "csy20-note-hash";

function subscribeToNoteHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(noteHashEvent, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(noteHashEvent, onChange);
  };
}

function readNoteHash(): EngineeringNoteId | null {
  return parseNoteHash(window.location.hash);
}

export function openEngineeringNote(id: EngineeringNoteId) {
  window.history.replaceState(null, "", `#notes-${id}`);
  window.dispatchEvent(new Event(noteHashEvent));
}

function canUseClipboard(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.writeText === "function"
  );
}

export function MagneticLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLAnchorElement>(null);

  const handlePointerMove = (event: PointerEvent<HTMLAnchorElement>) => {
    if (reduced || event.pointerType !== "mouse") return;
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    node.style.transform = `translate3d(${(nx * 7).toFixed(1)}px, ${(ny * 5).toFixed(1)}px, 0)`;
  };

  const handlePointerLeave = () => {
    const node = ref.current;
    if (node) node.style.transform = "";
  };

  return (
    <a
      ref={ref}
      href={href}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`magnetic-link ${className ?? ""}`}
    >
      {children}
    </a>
  );
}

export function CopyEmailButton({ email }: { email: string }) {
  const supported = useSyncExternalStore(
    subscribeNoop,
    canUseClipboard,
    () => false,
  );
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number>(0);
  const sound = useContext(SoundContext);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!supported) return null;

  const handleCopy = async () => {
    sound?.playDockTick();
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch {
      // Clipboard write may fail if permission is denied.
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Email address copied" : "Copy email address"}
      className={`folio-btn relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
        copied
          ? "copy-ripple border-[color-mix(in_srgb,var(--accent)_65%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] text-[var(--ink)]"
          : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
      }`}
    >
      <span aria-live="polite" className="inline-flex items-center gap-1">
        {copied ? (
          <>
            <svg
              aria-hidden="true"
              width="12"
              height="12"
              viewBox="0 0 14 14"
              fill="none"
              className="text-[var(--accent)]"
            >
              <path
                d="M2.5 7.5L5.5 10.5L11.5 3.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="check-stroke"
              />
            </svg>
            <span>Copied</span>
          </>
        ) : (
          "Copy"
        )}
      </span>
    </button>
  );
}

export function OpenNoteButton({ noteId }: { noteId: EngineeringNoteId }) {
  const sound = useContext(SoundContext);

  return (
    <button
      type="button"
      onClick={() => {
        sound?.playDockTick();
        openEngineeringNote(noteId);
      }}
      className="folio-btn cursor-pointer text-[12px] font-medium text-[var(--accent)] underline-offset-4 hover:underline"
    >
      Engineering notes
    </button>
  );
}

export function ProjectCardShell({
  id,
  className,
  children,
}: {
  id: string;
  className: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "id" | "className" | "children">) {
  return (
    <article
      id={id}
      className={className}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty(
          "--mx",
          `${event.clientX - rect.left}px`,
        );
        event.currentTarget.style.setProperty(
          "--my",
          `${event.clientY - rect.top}px`,
        );
      }}
    >
      {children}
    </article>
  );
}

export function FooterClientControls() {
  const mounted = useHydrated();
  if (!mounted) return null;
  return (
    <>
      <SoundToggle />
      <XRayToggle />
      <PageTelemetry />
    </>
  );
}

export function InteractiveOverlays() {
  const mounted = useHydrated();
  const reducedMotion = usePrefersReducedMotion();
  const seenOpening = useHasSeenOpening();
  const [opened, setOpened] = useState(false);
  const activeNote = useSyncExternalStore(
    subscribeToNoteHash,
    readNoteHash,
    () => null,
  );
  const play = reducedMotion || seenOpening || opened;

  const onLeave = useCallback(() => {
    document.documentElement.classList.remove("is-opening");
    setOpened(true);
  }, []);

  const closeNote = useCallback(() => {
    if (parseNoteHash(window.location.hash)) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
      window.dispatchEvent(new Event(noteHashEvent));
    }
  }, []);

  return (
    <>
      <Opening onLeave={onLeave} />
      {mounted ? (
        <>
          <CaseStudyDialog
            noteId={activeNote}
            onClose={closeNote}
            onNavigate={openEngineeringNote}
          />
          {play ? <SocialDock /> : null}
        </>
      ) : null}
    </>
  );
}
