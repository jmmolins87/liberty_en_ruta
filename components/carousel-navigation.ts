export function storyCounter(index: number, total: number) {
  return `Historia ${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
}

export function mountCarousel(root: HTMLElement) {
  const slides = root.querySelectorAll<HTMLElement>("[data-slide-index]");
  const dots = root.querySelectorAll<HTMLButtonElement>("[data-dot]");
  const jumps = root.querySelectorAll<HTMLButtonElement>("[data-jump]");
  const counter = root.querySelector<HTMLElement>("#carousel-counter")!;
  const previous = root.querySelector<HTMLButtonElement>("#prev-slide")!;
  const next = root.querySelector<HTMLButtonElement>("#next-slide")!;
  const total = slides.length;
  let current = 0;

  function showSlide(index: number) {
    const moveFocus = slides[current].contains(document.activeElement);
    current = (index + total) % total;
    slides.forEach((slide, i) => {
      slide.hidden = i !== current;
    });
    dots.forEach((dot, i) => {
      const active = i === current;
      dot.setAttribute("aria-current", String(active));
      dot.classList.toggle("w-8", active);
      dot.classList.toggle("w-2", !active);
      dot.classList.toggle("bg-primary", active);
      dot.classList.toggle("bg-outline-variant", !active);
    });
    jumps.forEach((jump, i) => {
      const active = i === current;
      jump.setAttribute("aria-current", String(active));
      jump.classList.toggle("border-primary", active);
      jump.classList.toggle("border-outline-variant", !active);
    });
    counter.textContent = storyCounter(current, total);
    if (moveFocus) slides[current].querySelector("a")?.focus({ preventScroll: true });
  }

  const controller = new AbortController();
  const options = { signal: controller.signal };
  previous.addEventListener("click", () => showSlide(current - 1), options);
  next.addEventListener("click", () => showSlide(current + 1), options);
  dots.forEach(dot => dot.addEventListener("click", () => showSlide(Number(dot.dataset.dot)), options));
  jumps.forEach(jump => jump.addEventListener("click", () => showSlide(Number(jump.dataset.jump)), options));
  root.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    showSlide(current + (event.key === "ArrowRight" ? 1 : -1));
  }, options);

  showSlide(0);
  return () => controller.abort();
}
