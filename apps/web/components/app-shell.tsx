"use client";

import Link from "next/link";
import { ReactNode } from "react";

type AppShellProps = {
  children: ReactNode;
  title?: string;
  actions?: ReactNode;
};

export function AppShell({ children, title = "沉浸式翻译", actions }: AppShellProps) {
  return (
    <div className="page-shell">
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark">译</span>
          <span>{title}</span>
        </Link>
        <div className="topbar-actions">{actions}</div>
      </header>
      {children}
    </div>
  );
}
