import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 pb-20 sm:px-8">
        {children}
      </main>
      <Footer />
    </>
  );
}
