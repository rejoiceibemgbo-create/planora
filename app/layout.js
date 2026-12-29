import { Geist, Geist_Mono } from "next/font/google";
import SyncProvider from "@/components/SyncProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "Planora — Modern Scheduling & Productivity",
  description:
    "Organise your schedule, calendar, tasks, and reminders in one calm, focused workspace.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F7F6FB] font-sans text-slate-900">
        <SyncProvider>{children}</SyncProvider>
      </body>
    </html>
  );
}
