import "@workspace/ui/globals.css";
import { Inter, PT_Serif } from "next/font/google";
import type { Viewport } from "next";
import { Providers } from "@/providers/providers";
import { DisableZoom } from "@/components/disable-zoom";
import { ViewTransitions } from "next-view-transitions";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/next";
import { ClerkProvider } from "@clerk/nextjs";

const fontSans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
});

const fontSerif = PT_Serif({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: ["400", "700"],
  style: ["normal", "italic"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://velora-web-blond.vercel.app";

export const metadata = {
  metadataBase: new URL(BASE_URL),
  icons: {
    icon: "/velora-logo.svg?v=202605142258",
  },
  openGraph: {
    title: "Velora - AI Agent for Customer Support",
    description: "AI Agent that actually understands your business",
    url: BASE_URL,
    siteName: "Velora",
    images: [
      {
        url: `/Screenshot.png`,
        width: 1915,
        height: 966,
        alt: "Velora",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Velora - AI Agent for Customer Support",
    description: "AI Agent that actually understands your business",
    images: ["/Screenshot.png"],
    creator: "@velora",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <ViewTransitions>
        <html lang="en" suppressHydrationWarning className="light no-scrollbar" style={{ colorScheme: "light" }}>
          <body
            className={`${fontSans.variable} ${fontSerif.variable} no-scrollbar font-sans antialiased bg-amber-50 selection:bg-[#406AAF]/5 box-border`}
          >
            <Providers>
              <DisableZoom />
              {children}
            </Providers>
            <Toaster position="top-center" />
            <Analytics />
          </body>
        </html>
      </ViewTransitions>
    </ClerkProvider>
  );
}
