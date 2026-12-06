import type { Metadata } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./portal.css";
import "./console.css";
import { SiteHeader } from "../components/site-header";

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
      <body>
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
