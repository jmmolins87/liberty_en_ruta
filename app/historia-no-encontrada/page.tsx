import { notFound } from "next/navigation";

export const metadata = { title: "Historia no encontrada", robots: { index: false } };

export default function MissingStoryPage() {
  notFound();
}
