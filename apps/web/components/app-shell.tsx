"use client";

import Image from "next/image";
import Link from "next/link";
import { ReactNode } from "react";

type AppShellProps = {
  children: ReactNode;
  title?: string;
  actions?: ReactNode;
  showNav?: boolean;
  center?: ReactNode;
};

export function AppShell({
  children,
  title = "BabelPDF翻译",
  actions,
  showNav = true,
  center
}: AppShellProps) {
  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-left">
          <Link href="/" className="brand" aria-label="返回首页">
            <span className="brand-mark" aria-hidden="true">
              <Image src="/icon.svg" alt="" width={34} height={34} priority />
            </span>
            <span>{title}</span>
          </Link>
          {showNav ? (
            <nav className="topnav" aria-label="主导航">
              <button type="button">产品</button>
              <button type="button">价格</button>
              <button type="button">下载</button>
              <button type="button">资源</button>
            </nav>
          ) : null}
        </div>
        {center ? <div className="topbar-center">{center}</div> : null}
        <div className="topbar-actions">{actions}</div>
      </header>
      {children}
    </div>
  );
}
