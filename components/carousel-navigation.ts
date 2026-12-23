export function photoCounter(index: number, total: number) {
  return `Foto ${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
}

export function mountCarousel(root: HTMLElement) {
  const slides = root.querySelectorAll<HTMLElement>("[data-slide-index]");
  const dots = root.querySelectorAll<HTMLButtonElement>("[data-dot]");
  const counter = root.querySelector<HTMLElement>("#carousel-counter")!;
  const total = slides.length;
  let current = 0;

  function showSlide(index: number, direction = Math.sign(index - current)) {
    current = index;
    if (direction) root.dataset.direction = direction === 1 ? "next" : "previous";
    slides.forEach((slide, i) => {
      slide.hidden = i !== current;
    });
    dots.forEach((dot, i) => {
      const active = i === current;
      dot.setAttribute("aria-current", String(active));
    });
    counter.textContent = photoCounter(current, total);
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  dots.forEach((dot, index) => dot.addEventListener("click", () => showSlide(index), options));
  const photos = root.querySelector<HTMLElement>("[data-swipe-photos]");
  let start: Touch | undefined;
  photos?.addEventListener("touchstart", event => {
    start = event.touches.length === 1 ? event.touches[0] : undefined;
  }, options);
  photos?.addEventListener("touchcancel", () => { start = undefined; }, options);
  photos?.addEventListener("touchend", event => {
    const first = start;
    start = undefined;
    const end = event.changedTouches[0];
    if (!first || !end || end.identifier !== first.identifier) return;
    const dx = end.clientX - first.clientX;
    const dy = end.clientY - first.clientY;
    if (Math.abs(dx) <= 40 || Math.abs(dx) <= Math.abs(dy)) return;
    event.preventDefault();
    const step = dx < 0 ? 1 : -1;
    showSlide((current + step + total) % total, step);
  }, { ...options, passive: false });
  showSlide(0);
  return () => controller.abort();
}
