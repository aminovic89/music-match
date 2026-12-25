import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import ServerWakeNotice from "./components/ServerWakeNotice";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Music Match",
  description: "Trouve des gens qui ressentent la musique comme toi",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <ServerWakeNotice />
      </body>
    </html>
  );
}
