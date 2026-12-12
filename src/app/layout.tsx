import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TenorProvider } from "@/components/TenorContext";
import { AppShell } from "@/components/AppShell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Tenor — Cross-Border Receivables & Daily FX Cover on Stripe",
  description:
    "Every risk on an unpaid invoice, priced by the day. Real Stripe test-mode invoicing, billing meters, credit grants, and webhook settlement.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <TenorProvider>
          <Suspense
            fallback={
              <div className="p-8 text-center text-sm text-slate-500">
                Loading Tenor...
              </div>
            }
          >
            <AppShell>{children}</AppShell>
          </Suspense>
        </TenorProvider>
      </body>
    </html>
  );
}
