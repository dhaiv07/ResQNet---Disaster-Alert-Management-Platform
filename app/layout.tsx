import type { Metadata } from "next";
import { IBM_Plex_Sans, Inter } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./portal.css";
import "./console.css";
import "./enterprise.css";
import { SiteHeader } from "../components/site-header";

const heading = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--resq-heading", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--resq-body", display: "swap" });

export const metadata: Metadata = {
  title: "RESQNET · District response",
  description:
    "Jammu and Kashmir district incident, rescue and relief coordination.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={heading.variable + " " + body.variable}>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
