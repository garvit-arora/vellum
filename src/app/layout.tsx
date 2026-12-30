import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { AppMotionProvider, RouteTransition } from "@/components/motion-primitives";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Vellum",
  description:
    "Future AGI Hacks (PS-03: Hiring & People). Recruiter console for novel question generation, live voice interviews, and evidence-linked rubrics.",
  icons: {
    icon: "/vellum.png",
    shortcut: "/vellum.png",
    apple: "/vellum.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FFFFFF] font-sans text-[#191919] antialiased">
        <AppMotionProvider>
          <RouteTransition>{children}</RouteTransition>
        </AppMotionProvider>
      </body>
    </html>
  );
}
