import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-[100dvh] w-full flex flex-col">
      <main className="flex-1 w-full max-w-xl mx-auto px-4 safe-top safe-bot">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
