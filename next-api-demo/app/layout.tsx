import type { Metadata } from "next";
import { AuthProvider } from "@/app/components/AuthContext";
import ThemeSwitcher from "@/app/components/ThemeSwitcher";
import "./globals.css";

export const metadata: Metadata = {
  title: "MarketHub",
  description: "An online shop with a storefront, order tracking, and store management.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        {/* One root provider makes session/auth functions available throughout the client app. */}
        <AuthProvider>{children}</AuthProvider>
        <ThemeSwitcher />
      </body>
    </html>
  );
}
