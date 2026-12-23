"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

type Drag = { from: number; over: number; pointer: number };

export function usePhotoDrag(move: (from: number, to: number) => void) {
  const list = useRef<HTMLOListElement>(null);
  const preview = useRef<HTMLImageElement>(null);
  const position = useRef({ x: 0, y: 0 });
  // Mirror of `drag` updated synchronously: pointermove/up can arrive before
  // React re-renders after pointerdown, and handlers must not miss them.
  const active = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const pointer = drag?.pointer;

  function target(x: number, y: number) {
    const row = list.current;
    if (!row) return -1;
    const rect = row.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return -1;
    const gap = parseFloat(getComputedStyle(row).rowGap);
    for (let i = 0; i < row.children.length; i++) {
      if (row.children[i].getBoundingClientRect().bottom + gap / 2 >= y) return i;
    }
    return -1;
  }

  useEffect(() => {
    if (pointer === undefined) return;
    const cancel = () => { active.current = null; setDrag(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") cancel(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", cancel);
    let frame = 0;
    let previous: typeof position.current | undefined;
    // Move the preview without re-rendering every photo on each pointer event.
    function update() {
      const row = list.current;
      const image = preview.current;
      if (!row || !image) return;
      frame = requestAnimationFrame(update);
      if (previous === position.current) return;
      const { x, y } = position.current;
      const rect = row.getBoundingClientRect();
      const direction = y < 130 && rect.top < 80 ? -1 : y > window.innerHeight - 60 && rect.bottom > window.innerHeight ? 1 : 0;
      if (direction) window.scrollBy({ top: direction * 9, behavior: "instant" });
      previous = direction ? undefined : position.current;
      const over = target(x, y);
      image.style.transform = `translate3d(${x}px,${y}px,0)`;
      setDrag(current => current && current.over !== over ? { ...current, over } : current);
    }
    frame = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", cancel);
    };
  }, [pointer]);

  function handle(from: number) {
    return {
      onPointerDown(event: PointerEvent<HTMLSpanElement>) {
        if (active.current || !event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        position.current = { x: event.clientX, y: event.clientY };
        active.current = { from, over: from, pointer: event.pointerId };
        setDrag(active.current);
      },
      onPointerMove(event: PointerEvent<HTMLSpanElement>) {
        if (active.current?.pointer !== event.pointerId) return;
        position.current = { x: event.clientX, y: event.clientY };
      },
      onPointerUp(event: PointerEvent<HTMLSpanElement>) {
        const current = active.current;
        if (current?.pointer !== event.pointerId) return;
        active.current = null;
        const to = target(event.clientX, event.clientY);
        setDrag(null);
        if (to >= 0 && to !== current.from) move(current.from, to);
      },
      onLostPointerCapture() { active.current = null; setDrag(null); },
      onPointerCancel() { active.current = null; setDrag(null); },
    };
  }

  return { drag, list, handle, preview };
}
