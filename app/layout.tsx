import "./globals.css";
export const metadata = { title: "Can I Snorkel Today?", description: "Marine conditions, snorkeling score and best time to go." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
