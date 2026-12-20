"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { socialLinks } from "../data/siteContent";
import { useTheme } from "./useTheme";
import { Icon } from "./ui/Icon";
import { MoonIcon, SunIcon } from "./ui/ThemeIcons";
import { useSound } from "./useSound";

const dockLinks = socialLinks.filter(
  (link) => link.icon !== "instagram" && link.icon !== "linkedin",
);

function useDockMagnification() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let media: MediaQueryList;
    try {
      media = window.matchMedia(
        "(min-width: 640px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
      );
    } catch {
      return;
    }
    const update = () => setAllowed(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  return allowed;
}

export function SocialDock({ homeHref = "#hero" }: { homeHref?: string } = {}) {
  const { theme, toggleTheme } = useTheme();
  const { playDockTick, playTone } = useSound();
  const canMagnify = useDockMagnification();
  const navRef = useRef<HTMLElement>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);
  const [retracted, setRetracted] = useState(false);
  const dockActiveRef = useRef(false);

  // Intelligently retract the dock when it would obscure focused controls or
  // while scrolling downward through dense content; restore on scroll-up,
  // near the top/bottom of the page, or when hovering near the bottom edge.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let lastScrollY = window.scrollY;
    let scrollAcc = 0;
    let rafId = 0;

    const isBottomZoneFocus = () => {
      const active = document.activeElement;
      if (
        !active ||
        active === document.body ||
        active === document.documentElement ||
        navRef.current?.contains(active)
      ) {
        return false;
      }
      const rect = active.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      const dockTop = window.innerHeight - 96;
      return rect.bottom > dockTop && rect.top < window.innerHeight;
    };

    const evaluateScroll = () => {
      rafId = 0;
      if (dockActiveRef.current) {
        setRetracted(false);
        return;
      }
      if (isBottomZoneFocus()) {
        setRetracted(true);
        return;
      }
      const y = window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      const nearTop = y < 140;
      const nearBottom = y + window.innerHeight >= docHeight - 140;
      if (nearTop || nearBottom) {
        scrollAcc = 0;
        setRetracted(false);
        lastScrollY = y;
        return;
      }
      const delta = y - lastScrollY;
      lastScrollY = y;
      if (delta > 0) {
        scrollAcc = Math.max(0, scrollAcc) + delta;
        if (scrollAcc > 70) setRetracted(true);
      } else if (delta < 0) {
        scrollAcc = Math.min(0, scrollAcc) + delta;
        if (scrollAcc < -28) setRetracted(false);
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(evaluateScroll);
    };

    const onFocusChange = () => {
      if (dockActiveRef.current) {
        setRetracted(false);
        return;
      }
      setRetracted(isBottomZoneFocus());
    };

    const onPointerMove = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (event.clientY >= window.innerHeight - 72) {
        setRetracted(false);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("focusin", onFocusChange);
    window.addEventListener("focusout", onFocusChange);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("focusin", onFocusChange);
      window.removeEventListener("focusout", onFocusChange);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  const playDockCue = (index: number) => {
    if (playTone) playTone({ kind: "dock", index });
    else playDockTick();
  };

  const controlMotion = (index: number) => {
    const distance =
      hoveredIndex === null ? Infinity : Math.abs(hoveredIndex - index);
    const signedOffset = hoveredIndex === null ? 0 : index - hoveredIndex;

    let scale = 1;
    let translateY = 0;
    let translateX = 0;
    if (canMagnify && distance < 3) {
      // Smooth bell curve magnification + gentle horizontal neighbor displacement.
      const falloff = Math.cos((distance / 3) * (Math.PI / 2)) ** 1.6;
      scale = 1 + 0.22 * falloff;
      translateY = -8.5 * falloff;
      if (distance > 0) {
        translateX = Math.sign(signedOffset) * (distance === 1 ? 4.5 : 2);
      }
    }
    if (pressedIndex === index) {
      scale *= 0.91;
      translateY += 1.5;
    }

    const style: CSSProperties = {
      transformOrigin: "bottom center",
      transform: `translate3d(${translateX.toFixed(2)}px, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
      transition: canMagnify
        ? pressedIndex === index
          ? "transform 95ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms, color 150ms"
          : "transform 280ms cubic-bezier(0.22, 1.38, 0.36, 1), background-color 150ms, color 150ms"
        : undefined,
    };

    return {
      style,
      onPointerEnter: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType === "touch") return;
        if (canMagnify) setHoveredIndex(index);
        playDockCue(index);
      },
      onPointerDown: () => {
        setPressedIndex(index);
      },
      onPointerUp: () => {
        setPressedIndex(null);
      },
      onPointerCancel: () => {
        setPressedIndex(null);
      },
    };
  };

  const icon = (node: ReactNode) => (
    <span className="dock-icon" aria-hidden="true">
      {node}
    </span>
  );

  return (
    <nav
      ref={navRef}
      className="dock-shell"
      data-retracted={retracted ? "true" : undefined}
      aria-label="Social shortcuts"
      onPointerEnter={() => {
        dockActiveRef.current = true;
        setRetracted(false);
      }}
      onPointerLeave={() => {
        dockActiveRef.current = false;
        setHoveredIndex(null);
        setPressedIndex(null);
      }}
      onFocus={() => {
        dockActiveRef.current = true;
        setRetracted(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          dockActiveRef.current = false;
        }
      }}
    >
      <a
        className="dock-item"
        href={homeHref}
        aria-label="Home"
        {...controlMotion(0)}
        onClick={() => playDockCue(0)}
      >
        {icon(<Icon name="home" size={20} />)}
        <span className="dock-tooltip" aria-hidden="true">
          Home
        </span>
      </a>
      {dockLinks.map((link, index) => {
        const external = !link.href.startsWith("mailto:");
        return (
          <a
            key={link.icon}
            className="dock-item"
            href={link.href}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            aria-label={`${link.label}${external ? " (opens in a new tab)" : ""}`}
            {...controlMotion(index + 1)}
            onClick={() => playDockCue(index + 1)}
          >
            {icon(<Icon name={link.icon} size={20} />)}
            <span className="dock-tooltip" aria-hidden="true">
              {link.icon === "x"
                ? "X"
                : link.icon === "threads"
                  ? "Threads"
                  : link.label}
            </span>
          </a>
        );
      })}
      <button
        className="dock-item"
        data-theme-toggle="true"
        type="button"
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
        {...controlMotion(dockLinks.length + 1)}
        onClick={(event) => {
          const nextTheme = theme === "dark" ? "light" : "dark";
          if (playTone) playTone({ kind: "theme", next: nextTheme });
          else playDockTick();
          const rect = event.currentTarget.getBoundingClientRect();
          const origin =
            rect.width > 0 && rect.height > 0
              ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
              : undefined;
          toggleTheme(origin);
        }}
      >
        {icon(theme === "dark" ? <SunIcon /> : <MoonIcon />)}
        <span className="dock-tooltip" aria-hidden="true">
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </span>
      </button>
    </nav>
  );
}
