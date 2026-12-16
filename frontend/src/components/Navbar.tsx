"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { clearSession, getStoredUser } from "@/lib/api";
import type { UserProfile } from "@/lib/types";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    setUser(getStoredUser());
  }, [pathname]);

  if (pathname === "/login") return null;

  const isAdminOrManager = user?.roles.some((r) =>
    ["SYSTEM_ADMIN", "WORKFLOW_ADMIN", "MANAGER"].includes(r)
  );

  const handleLogout = () => {
    clearSession();
    router.push("/login");
  };

  const navLinkClass = (href: string) =>
    `px-3 py-2 rounded-md text-sm font-medium transition ${
      pathname === href
        ? "bg-blue-700 text-white"
        : "text-blue-100 hover:bg-blue-800 hover:text-white"
    }`;

  return (
    <header className="bg-blue-900 text-white shadow">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="font-bold text-lg tracking-tight flex items-center gap-2">
            <span className="bg-white text-blue-900 px-2 py-0.5 rounded text-xs font-extrabold">WF</span>
            <span>Workflow &amp; Auth</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            <Link href="/" className={navLinkClass("/")}>
              Dashboard
            </Link>
            <Link href="/requests/new" className={navLinkClass("/requests/new")}>
              + สร้างคำร้องใหม่
            </Link>
            <Link href="/org-chart" className={navLinkClass("/org-chart")}>
              Org Chart
            </Link>
            {isAdminOrManager && (
              <Link href="/notifications" className={navLinkClass("/notifications")}>
                Email Logs
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          {user && (
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold leading-tight">{user.employee.full_name}</div>
              <div className="text-xs text-blue-200">
                {user.employee.position_title} ({user.employee.department_name})
              </div>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="bg-blue-800 hover:bg-blue-700 text-xs font-medium px-3 py-1.5 rounded border border-blue-600"
          >
            สลับผู้ใช้ / ออกจากระบบ
          </button>
        </div>
      </div>
    </header>
  );
}
