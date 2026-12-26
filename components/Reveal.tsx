"use client";

import { useEffect } from "react";

// Soft entrance/scroll reveal for [data-reveal] elements. Native
// IntersectionObserver + CSS opacity/transform only: no animation library
// and no per-frame JS, so scrolling stays on the compositor. The hidden
// start state is gated on html.reveal-ready, added only when motion is
// allowed, so no-JS and reduced-motion visits render fully visible.
export default function Reveal() {
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;
    const root = document.documentElement;
    root.classList.add("reveal-ready");
    const timers = new Set<number>();

    const finish = (el: Element) => {
      // Drop the reveal hooks once settled so the element's own hover/focus
      // transitions and transforms behave exactly as before.
      el.classList.remove("reveal-in");
      el.removeAttribute("data-reveal");
      (el as HTMLElement).style.removeProperty("--reveal-delay");
    };
    const reveal = (el: Element, instant = false) => {
      observer.unobserve(el);
      if (instant) { finish(el); return; }
      el.classList.add("reveal-in");
      const delay = Number.parseFloat(
        getComputedStyle(el).getPropertyValue("--reveal-delay"),
      ) || 0;
      const timer = window.setTimeout(() => { timers.delete(timer); finish(el); }, 760 + delay);
      timers.add(timer);
    };

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) reveal(entry.target);
      }
    }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
    const watch = (scope: ParentNode) => {
      scope.querySelectorAll("[data-reveal]:not(.reveal-in)")
        .forEach((el) => observer.observe(el));
    };
    watch(document);

    // Keyboard focus must never land on a still-hidden element.
    const onFocus = (event: FocusEvent) => {
      const el = (event.target as Element | null)?.closest?.("[data-reveal]");
      if (el) reveal(el, true);
    };
    document.addEventListener("focusin", onFocus);

    // Client-side navigations and streamed blocks mount new [data-reveal]
    // elements after mount; batch the rescan into one frame.
    let queued = false;
    const mutation = new MutationObserver((records) => {
      if (queued || !records.some((r) => r.addedNodes.length)) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; watch(document); });
    });
    mutation.observe(document.body, { childList: true, subtree: true });

    const onPreference = () => {
      if (!preference.matches) return;
      root.classList.remove("reveal-ready");
      document.querySelectorAll("[data-reveal]").forEach(finish);
    };
    preference.addEventListener("change", onPreference);

    return () => {
      observer.disconnect();
      mutation.disconnect();
      document.removeEventListener("focusin", onFocus);
      preference.removeEventListener("change", onPreference);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);
  return null;
}
