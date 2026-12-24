"use client";

import { useEffect } from "react";

// Marks [data-reveal] elements for a soft fade/rise as they enter the
// viewport (including above the fold on load). The hidden start state is
// gated on html.reveal-ready, which this component adds only when motion
// is allowed, so no-JS and reduced-motion visits render fully visible.
export default function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("reveal-ready");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("reveal-in");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    const watch = (scope: ParentNode) => {
      scope.querySelectorAll("[data-reveal]:not(.reveal-in)").forEach((el) => observer.observe(el));
    };
    watch(document);
    // Client-side navigations mount new [data-reveal] blocks after mount.
    const mutation = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element) {
            if (node.matches("[data-reveal]")) observer.observe(node);
            watch(node);
          }
        }
      }
    });
    mutation.observe(document.body, { childList: true, subtree: true });
    return () => { observer.disconnect(); mutation.disconnect(); };
  }, []);
  return null;
}
