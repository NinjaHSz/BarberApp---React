import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/lib/providers";
import { FloatingDock } from "@/components/layout/floating-dock";
import { KeyboardNavigation } from "@/components/layout/keyboard-navigation";

export const metadata: Metadata = {
  title: "Painel — BarberApp",
  description: "Sistema de gestão para barbearias",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BarberApp",
  },
  icons: {
    apple: "/logo.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="antialiased bg-system-bg text-label selection:bg-tint selection:text-on-tint flex h-dvh w-full overflow-hidden"
      >
        <Providers>
          <KeyboardNavigation />
          <div className="flex h-full w-full overflow-hidden relative">
            <main className="flex-1 h-full overflow-y-auto overflow-x-hidden custom-scroll relative">
              {children}
            </main>
            <FloatingDock />
          </div>
        </Providers>
      </body>
    </html>
  );
}
