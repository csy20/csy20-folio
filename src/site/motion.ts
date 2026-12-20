"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

export const ease = [0.22, 1, 0.36, 1] as const;

/** Duration tokens in ms; mirrored by the --dur-* CSS variables. */
export const dur = {
  press: 100,
  hover: 180,
  standard: 240,
  layout: 340,
  dialog: 380,
} as const;

export const easeCss = "cubic-bezier(0.22, 1, 0.36, 1)";

/** True for ~durationMs whenever `value` changes after the initial render. */
export function useValuePulse(value: string | number, durationMs = 420): boolean {
  const [state, setState] = useState<{ prev: string | number; pulsing: boolean }>({
    prev: value,
    pulsing: false,
  });

  if (state.prev !== value) {
    setState({ prev: value, pulsing: true });
  }

  useEffect(() => {
    if (!state.pulsing) return;
    const id = window.setTimeout(() => {
      setState((current) =>
        current.pulsing ? { ...current, pulsing: false } : current,
      );
    }, durationMs);
    return () => window.clearTimeout(id);
  }, [state.pulsing, state.prev, durationMs]);

  return state.pulsing;
}

/** True while the element is (nearly) on screen; pauses loops that would run unseen. */
export function useInView<T extends Element>(
  ref: RefObject<T | null>,
  rootMargin = "120px",
): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries.at(-1);
        if (last) setInView(last.isIntersecting);
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, rootMargin]);
  return inView;
}

type SpringOptions = { stiffness?: number; damping?: number; epsilon?: number };

/**
 * A tiny two-axis spring. It only schedules animation frames while the value is
 * still settling, so an idle page runs no loop at all.
 */
export function createSpring2D(
  onUpdate: (x: number, y: number) => void,
  { stiffness = 190, damping = 13, epsilon = 0.01 }: SpringOptions = {},
) {
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let tx = 0;
  let ty = 0;
  let raf = 0;
  let last = 0;

  const step = (now: number) => {
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
    last = now;
    vx += (-stiffness * (x - tx) - damping * vx) * dt;
    vy += (-stiffness * (y - ty) - damping * vy) * dt;
    x += vx * dt;
    y += vy * dt;
    const settled =
      Math.abs(x - tx) < epsilon &&
      Math.abs(y - ty) < epsilon &&
      Math.abs(vx) < epsilon &&
      Math.abs(vy) < epsilon;
    if (settled) {
      x = tx;
      y = ty;
      raf = 0;
    } else {
      raf = window.requestAnimationFrame(step);
    }
    onUpdate(x, y);
  };

  return {
    set(nextX: number, nextY: number) {
      tx = nextX;
      ty = nextY;
      if (!raf) {
        last = performance.now();
        raf = window.requestAnimationFrame(step);
      }
    },
    snap(nextX: number, nextY: number) {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      x = tx = nextX;
      y = ty = nextY;
      vx = vy = 0;
      onUpdate(x, y);
    },
    destroy() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

type ActiveViewTransition = {
  finished: Promise<void>;
  skipTransition?: () => void;
};

let activeTransition: ActiveViewTransition | null = null;

/** Run a DOM update inside a View Transition when the browser supports one. */
export function runViewTransition(update: () => void, types?: string[]): void {
  const doc = document as Document & {
    startViewTransition?: (cb: (() => void) | { update: () => void; types?: string[] }) => unknown;
  };
  if (typeof doc.startViewTransition !== "function" || prefersReducedMotion()) {
    update();
    return;
  }
  activeTransition?.skipTransition?.();
  const root = document.documentElement;
  const tagged = types ?? [];
  tagged.forEach((name) => root.classList.add(`vt-${name}`));
  try {
    const transition = doc.startViewTransition(update) as ActiveViewTransition;
    activeTransition = transition;
    transition.finished.catch(() => {}).finally(() => {
      if (activeTransition === transition) activeTransition = null;
      tagged.forEach((name) => root.classList.remove(`vt-${name}`));
    });
  } catch {
    activeTransition = null;
    tagged.forEach((name) => root.classList.remove(`vt-${name}`));
    update();
  }
}

export function subscribeNoop() {
  return () => {};
}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function subscribeToReducedMotion(onChange: () => void) {
  try {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  } catch {
    return () => {};
  }
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    () => false,
  );
}
