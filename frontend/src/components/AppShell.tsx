"use client";

import {
  ArrowLeftRight,
  ChevronDown,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Network,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/ToastProvider";
import { api, clearSession, getStoredToken, getStoredUser, setSession } from "@/lib/api";
import type { DemoUserItem, UserProfile } from "@/lib/types";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [demoUsers, setDemoUsers] = useState<DemoUserItem[]>([]);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const isLoginPage = pathname === "/login";

  useEffect(() => {
    setMobileMenuOpen(false);
    setSwitcherOpen(false);
    if (isLoginPage) return;

    const stored = getStoredUser();
    setUser(stored);

    if (getStoredToken()) {
      api
        .dashboardSummary()
        .then((s) => setPendingCount(s.pending_my_approval))
        .catch(() => {});
      api
        .demoUsers()
        .then(setDemoUsers)
        .catch(() => {});
    }
  }, [pathname, isLoginPage]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  const isAdminOrManager = user?.roles.some((r) =>
    ["SYSTEM_ADMIN", "WORKFLOW_ADMIN", "MANAGER"].includes(r)
  );

  const handleQuickSwitch = async (username: string) => {
    setSwitching(true);
    try {
      const res = await api.login(username, "password123");
      setSession(res.access_token, res.user);
      setUser(res.user);
      setSwitcherOpen(false);
      showToast(`สลับบัญชีเป็น ${res.user.employee.full_name} (${res.user.employee.position_title})`, "info");
      window.location.reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "สลับบัญชีไม่สำเร็จ", "error");
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = () => {
    clearSession();
    router.push("/login");
  };

  const navItems = [
    {
      href: "/",
      label: "Dashboard & คำร้อง",
      icon: LayoutDashboard,
      badge: pendingCount > 0 ? pendingCount : null,
    },
    {
      href: "/requests/new",
      label: "สร้างคำร้องใหม่",
      icon: FilePlus2,
      badge: null,
    },
    {
      href: "/org-chart",
      label: "โครงสร้างองค์กร",
      icon: Network,
      badge: null,
    },
    ...(isAdminOrManager
      ? [
          {
            href: "/notifications",
            label: "ประวัติแจ้งเตือนอีเมล",
            icon: Mail,
            badge: null,
          },
        ]
      : []),
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-slate-900 via-blue-950 to-indigo-950 text-white">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center shadow-md shadow-indigo-900/50">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-sm tracking-tight leading-tight">Workflow &amp; Auth</div>
            <div className="text-[11px] text-blue-200/80">Enterprise Portal</div>
          </div>
        </Link>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-slate-300 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        <div className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-blue-300/60">
          เมนูหลัก
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-indigo-950/50"
                  : "text-blue-100/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.badge !== null && (
                <span className="bg-amber-400 text-slate-950 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Current User & Quick Switcher */}
      {user && (
        <div className="p-3 border-t border-white/10 space-y-2 relative">
          {switcherOpen && (
            <div className="absolute bottom-full left-3 right-3 mb-2 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-40">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                <span>สลับบัญชีทดสอบ (Quick Switch)</span>
                <button onClick={() => setSwitcherOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {demoUsers.map((du) => {
                  const isCurrent = du.username === user.username;
                  return (
                    <button
                      key={du.username}
                      disabled={switching || isCurrent}
                      onClick={() => handleQuickSwitch(du.username)}
                      className={`w-full text-left px-3 py-2 flex items-center gap-2.5 transition ${
                        isCurrent
                          ? "bg-indigo-50/70 cursor-default"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <Avatar name={du.full_name} department={du.department_name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                          <span>{du.full_name}</span>
                          {isCurrent && (
                            <span className="text-[10px] bg-indigo-600 text-white px-1.5 py-0.2 rounded">
                              ใช้งานอยู่
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {du.position_title} • {du.department_name}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white/10 p-3 flex items-center gap-3">
            <Avatar
              name={user.employee.full_name}
              department={user.employee.department_name}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">{user.employee.full_name}</div>
              <div className="text-[11px] text-blue-200/80 truncate">{user.employee.position_title}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-xs font-medium text-white transition"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>สลับผู้ใช้</span>
              <ChevronDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-blue-100 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกระบบ</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f6fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen shadow-xl">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="lg:hidden h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm text-slate-900">Workflow &amp; Authorization</span>
          {user ? (
            <Avatar name={user.employee.full_name} department={user.employee.department_name} size="sm" />
          ) : (
            <div className="w-7" />
          )}
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
