import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import type { Metadata } from "next";
import { AuthProvider } from "@/app/components/AuthContext";
import QueryProvider from "@/app/components/QueryProvider";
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
        {/* QueryProvider holds the server data that client components share. */}
        {/* One root provider makes session/auth functions available throughout the client app. */}
        <QueryProvider>
          <AuthProvider>{children}</AuthProvider>
          {/* One fixed corner for both, placed by globals.css so it never covers the cart or the admin menu. */}
          <div className="cornerTools">
            <ThemeSwitcher />
            {/* Shows the cached data while developing. Production builds leave it out. */}
            <ReactQueryDevtools buttonPosition="relative" />
          </div>
        </QueryProvider>
      </body>
    </html>
  );
}
