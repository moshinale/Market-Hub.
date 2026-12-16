import type { Metadata } from "next";
import { AuthProvider } from "@/app/components/AuthContext";
import ThemeSwitcher from "@/app/components/ThemeSwitcher";
import "./globals.css";

export const metadata: Metadata = {
  title: "Internship Task & Shop Demo",
  description: "A Next.js learning project with authentication, tasks, and a sample shop.",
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
