import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const alegreya = localFont({
  src: "../public/fonts/alegreya-latin.woff2",
  weight: "400 800",
  style: "normal",
  variable: "--font-next-display",
  display: "swap",
});

const crimsonPro = localFont({
  src: "../public/fonts/crimson-pro-latin.woff2",
  weight: "400 600",
  style: "normal",
  variable: "--font-next-serif",
  display: "swap",
});

const barlowCondensed = localFont({
  src: [
    { path: "../public/fonts/barlow-condensed-400.woff2", weight: "400", style: "normal" },
    { path: "../public/fonts/barlow-condensed-500.woff2", weight: "500", style: "normal" },
    { path: "../public/fonts/barlow-condensed-600.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-next-ui",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Anvesh Rathore | One Piece Portfolio",
  description: "Sailing toward the version of myself I haven’t discovered yet.",
  icons: {
    icon: [
      { url: "/favicon-light.png", media: "(prefers-color-scheme: light)", sizes: "192x192", type: "image/png" },
      { url: "/favicon-dark.png", media: "(prefers-color-scheme: dark)", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#040b16",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${alegreya.variable} ${crimsonPro.variable} ${barlowCondensed.variable} bg-black font-sans antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
