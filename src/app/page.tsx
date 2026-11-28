import { Landing, LandingFooter } from "@/components/Landing";

export default function Home() {
  return (
    <main className="app-main mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-5 sm:px-6">
      <Landing />
      <LandingFooter />
    </main>
  );
}
