import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import Navbar from '@/components/Navbar';
import AuthTokenBridge from '@/components/AuthTokenBridge';

export const metadata = {
  title: "AiCompanion — stories with a pulse",
  description: "Create distinctive fictional companions and spend time in their world.",
};

export default function RootLayout({ children }) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body>
          <AuthTokenBridge />
          <Navbar />
          <main>
            {children}
          </main>
        </body>
      </html>
    </ClerkProvider>
  );
}
