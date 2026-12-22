export function photoCounter(index: number, total: number) {
  return `Foto ${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
}

export function mountCarousel(root: HTMLElement) {
  const slides = root.querySelectorAll<HTMLElement>("[data-slide-index]");
  const dots = root.querySelectorAll<HTMLButtonElement>("[data-dot]");
  const counter = root.querySelector<HTMLElement>("#carousel-counter")!;
  const total = slides.length;
  let current = 0;

  function showSlide(index: number) {
    const direction = Math.sign(index - current);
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
  showSlide(0);
  return () => controller.abort();
}
