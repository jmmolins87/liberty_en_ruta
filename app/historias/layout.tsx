import Header from "@/components/Header";
import Footer from "@/components/Footer";

export default function StoriesLayout({ children }: LayoutProps<"/historias">) {
  return (
    <div className="min-h-dvh flex flex-col">
      <Header active="/historias" />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-gutter-md md:px-page-margin py-gutter-lg md:py-section">
        {children}
      </main>
      <Footer />
    </div>
  );
}
