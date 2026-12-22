import sharp from "sharp";
import type { NewStory } from "@/lib/stories";

const background = "#122e2b";
const width = 1080;
const height = 1920;
const margin = 80;
const textWidth = width - 2 * margin;

function renderText(value: string) {
  // Sharp interprets the text as Pango markup. Keep the author's text literal.
  const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return sharp({ text: {
    text: '<span foreground="#fff8eb">' + escaped + "</span>",
    font: "sans 44", width: textWidth, rgba: true, wrap: "word-char", spacing: 9,
  } });
}

// Measure the actual typeset text, keeping whole words where possible. Extra
// pages hold the rest of the narrative, including text beyond the feed limit.
export async function storyPages(story: NewStory, photoCount: number) {
  const { title, location, region, coordinates, startDate, endDate, summary } = story;
  const header = [
    title, location + ", " + region,
    coordinates && coordinates.latitude + ", " + coordinates.longitude,
    startDate && (startDate === endDate ? startDate : startDate + " – " + endDate),
  ].filter(Boolean).join("\n");
  let remaining = Array.from((header + "\n\n" + summary).replace(/\r\n?/g, "\n"));
  const pages: string[] = [];
  while (remaining.length) {
    const limit = pages.length < photoCount ? 460 : 1380;
    let count = Math.min(remaining.length, limit === 460 ? 240 : 780);
    for (;;) {
      const candidate = remaining.slice(0, count).join("").trim();
      if (!candidate) break;
      // Bound the raster size even for many embedded newlines.
      const lines = candidate.split("\n").length;
      const measured = lines > 25 ? lines * 60 : (await renderText(candidate).metadata()).height;
      if (measured <= limit) break;
      if (count === 1) throw new Error("No se pudo ajustar el texto.");
      count = Math.max(1, Math.min(count - 1, Math.floor(count * limit / measured)));
    }
    if (count < remaining.length && !/\s/.test(remaining[count])) {
      for (let i = count - 1; i > count / 2; i--) {
        if (/\s/.test(remaining[i])) { count = i + 1; break; }
      }
    }
    const page = remaining.slice(0, count).join("");
    if (page.trim()) pages.push(page);
    remaining = remaining.slice(count);
  }
  return pages;
}

export async function storySlide(photo?: File, page?: string) {
  const layers = [];
  if (photo) {
    const image = await sharp(await photo.arrayBuffer(), { limitInputPixels: 40_000_000 })
      .autoOrient().resize(width, page ? 890 : 1460, { fit: "contain", background }).png().toBuffer();
    layers.push({ input: image, top: 220, left: 0 });
  }
  if (page) {
    const { data, info } = await renderText(page.trim()).png().toBuffer({ resolveWithObject: true });
    layers.push({ input: data, top: photo ? 1160 : Math.round((height - info.height) / 2), left: margin });
  }
  return sharp({ create: { width, height, channels: 3, background } })
    .composite(layers).jpeg({ quality: 92 }).toBuffer();
}
