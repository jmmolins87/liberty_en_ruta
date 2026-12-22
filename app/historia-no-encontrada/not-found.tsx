import Header from "@/components/Header";
import MissingStory from "@/app/historias/not-found";

export default function MissingStoryNotice() {
  return (
    <>
      <Header active="/historias" />
      <main className="max-w-3xl mx-auto px-gutter-md py-section"><MissingStory /></main>
    </>
  );
}
