import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OBG — Kindle Dashboard",
  description: "Um pequeno painel para o que importa. Dashboard e-ink open source.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
