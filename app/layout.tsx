import "./style.css";
import { base } from "../lib/db";
export const metadata = {
  metadataBase: new URL(base),
  title: "W — Big ideas. Before they’re big.",
  robots: { index: false, follow: false },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: `try { if (document.cookie.split('; ').some((value) => value === 'theme=dark')) document.body.classList.add('dark'); } catch {}` }} />
        {children}
      </body>
    </html>
  );
}
