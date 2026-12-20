import { prefersReducedMotion } from "./motion";

/** Resolves once smooth scrolling has settled (scrollend, with a safe fallback). */
function afterScroll(fallbackMs = 750): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener("scrollend", finish);
      resolve();
    };
    window.addEventListener("scrollend", finish, { once: true });
    window.setTimeout(finish, fallbackMs);
  });
}

/** Briefly outline an element so the visitor sees where they landed. */
export function flashTarget(element: Element | null, durationMs = 1600) {
  if (!element) return;
  element.classList.remove("is-target-flash");
  // Restart the animation when the same element is flashed twice.
  void (element as HTMLElement).offsetWidth;
  element.classList.add("is-target-flash");
  window.setTimeout(() => element.classList.remove("is-target-flash"), durationMs);
}

/** Outline every merge day in the activity calendar for a moment. */
export function pulseMergeDays(durationMs = 2200) {
  const root = document.documentElement;
  root.classList.add("is-merge-pulse");
  window.setTimeout(() => root.classList.remove("is-merge-pulse"), durationMs);
}

export function isPlainLeftClick(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * Scroll to a section below the sticky header (scroll-padding handles the offset),
 * keep the URL hash honest, and run `then` once the page has settled.
 */
export async function goToSection(
  id: string,
  options: {
    flash?: string[];
    then?: () => void;
  } = {},
) {
  const target = document.getElementById(id);
  if (!target) return;
  const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
  try {
    window.history.pushState(null, "", `#${id}`);
  } catch {
    // History can be restricted in embedded contexts; navigation still works.
  }
  target.scrollIntoView({ behavior, block: "start" });
  if (behavior === "smooth") await afterScroll();
  options.flash?.forEach((flashId) => flashTarget(document.getElementById(flashId)));
  options.then?.();
}
