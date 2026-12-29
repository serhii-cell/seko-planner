import type { Metadata, Viewport } from "next"
import { Geist, IBM_Plex_Mono } from "next/font/google"

import { Toaster } from "@/components/ui/sonner"
import { isDark } from "@/lib/theme"
import { cn } from "@/lib/utils"

import "./globals.css"

const geist = Geist({ subsets: ["latin", "cyrillic"], variable: "--font-sans" })
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-plex-mono",
})

export const metadata: Metadata = {
  title: "Seko Workspace",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Seko", statusBarStyle: "default" },
}
export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: (await isDark()) ? "#0a0a0a" : "#ffffff",
    viewportFit: "cover",
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const dark = await isDark()
  return (
    <html
      lang="uk"
      className={cn(
        "font-sans antialiased",
        dark && "dark",
        geist.variable,
        plexMono.variable
      )}
    >
      <body>
        {children}
        <Toaster theme={dark ? "dark" : "light"} position="bottom-center" />
      </body>
    </html>
  )
}
