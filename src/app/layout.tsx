import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans, Pixelify_Sans, Press_Start_2P, Source_Serif_4 } from "next/font/google";
import { MODE_SCRIPT } from "@/components/Mode";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"] });
const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });
const serif = Source_Serif_4({ variable: "--font-cv-serif", subsets: ["latin"] });
const pixel = Press_Start_2P({ variable: "--font-pixel-title", subsets: ["latin"], weight: "400" });
const dialog = Pixelify_Sans({ variable: "--font-pixel-dialog", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Resume it: tailor your CV to any job",
  description: "Tailor your CV to a job, score it like a real ATS, write the cover letter and apply.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-mode="pro"
      suppressHydrationWarning
      className={`${display.variable} ${sans.variable} ${mono.variable} ${serif.variable} ${pixel.variable} ${dialog.variable} h-full antialiased`}
    >
      <head>
        {/* Pick the saved look (Professional / Crew) before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: MODE_SCRIPT }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
