import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { DespensaProvider } from "@/hooks/use-despensa";
import { ThemeProvider } from "@/hooks/use-theme";
import { THEME_STORAGE_KEY } from "@/lib/constants";
import { ToastViewport } from "@/components/ui/toast-viewport";

const inter = localFont({
  src: "./fonts/InterVariable.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

const manrope = localFont({
  src: "./fonts/Manrope.ttf",
  weight: "200 800",
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Despensa+ | Gestão Doméstica de Alimentos e Redução de Desperdício",
  description:
    "Plataforma de controle de estoque doméstico, listas de compras, alertas de validade e combate ao desperdício alimentar — Projeto de Extensão Faculdade de Tecnologia SENAI Félix Guisard.",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var stored = localStorage.getItem("${THEME_STORAGE_KEY}");
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (stored === "dark" || (!stored && prefersDark)) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${manrope.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background text-text-primary antialiased">
        <ThemeProvider>
          <DespensaProvider>
            {children}
            <ToastViewport />
          </DespensaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
