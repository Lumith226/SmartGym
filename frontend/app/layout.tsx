import type { Metadata } from 'next';
import { Roboto, Saira_Extra_Condensed, JetBrains_Mono } from 'next/font/google';
import { AppShell } from '../components/app-shell';
import { BoostcampMotionObserver } from '../components/boostcamp-motion';
import { THEME_INIT_SCRIPT } from '../lib/theme';
import { Toaster } from '../components/ui/toaster';
import { ConfirmDialogHost } from '../components/ui/confirm-dialog';
import { ViValidation } from '../components/vi-validation';
import './globals.css';

const roboto = Roboto({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '700'],
  variable: '--font-roboto',
  display: 'swap',
});

const condensed = Saira_Extra_Condensed({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '700', '800'],
  variable: '--font-condensed',
  display: 'swap',
});

// Wordmark faces of the program posters; loaded only where a poster uses them.

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SmartGym — Phòng tập AI & Thư viện bài tập',
  description: 'Phân tích tư thế trực tiếp qua Camera hoặc Video bằng AI, tra cứu thư viện bài tập và theo dõi tiến độ.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${roboto.variable} ${condensed.variable} ${jetbrainsMono.variable} scroll-smooth`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-dvh overflow-x-hidden bg-background font-sans text-foreground antialiased has-[.cms-shell]:overflow-x-clip">
        <a
          href="#noi-dung-chinh"
          className="skip-link fixed left-2 top-2 z-50 -translate-y-[200%] rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:translate-y-0"
        >
          Bỏ qua điều hướng
        </a>
        <BoostcampMotionObserver />
        <AppShell>{children}</AppShell>
        <Toaster />
        <ConfirmDialogHost />
        <ViValidation />
      </body>
    </html>
  );
}
