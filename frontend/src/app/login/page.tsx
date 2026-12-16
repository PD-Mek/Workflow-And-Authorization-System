"use client";

import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  GitBranch,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/ToastProvider";
import { api, setSession } from "@/lib/api";
import type { DemoUserItem } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [username, setUsername] = useState("karn.ops");
  const [password, setPassword] = useState("password123");
  const [showPassword, setShowPassword] = useState(false);
  const [demoUsers, setDemoUsers] = useState<DemoUserItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api
      .demoUsers()
      .then(setDemoUsers)
      .catch(() => {});
  }, []);

  const performLogin = async (u: string, p: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(u, p);
      setSession(res.access_token, res.user);
      showToast(`ยินดีต้อนรับคุณ ${res.user.employee.full_name}`, "success");
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(username, password);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f4f6fb]">
      {/* Left Brand Hero Panel */}
      <div className="lg:w-[44%] bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-900 text-white p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-blue-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2.5 bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-full text-xs font-semibold text-blue-100 mb-8">
            <ShieldCheck className="w-4 h-4 text-blue-300" />
            <span>Enterprise Workflow &amp; Authorization</span>
          </div>

          <h1 className="text-3xl lg:text-4xl font-bold leading-tight tracking-tight">
            ระบบทดสอบการอนุมัติเอกสารองค์กร
          </h1>
          <p className="mt-4 text-sm lg:text-base text-blue-100/80 leading-relaxed">
            รองรับทั้งการอนุมัติภายในแผนกและข้ามแผนก คำนวณสายอนุมัติอัตโนมัติจากผังองค์กร
            พร้อมบันทึก Audit Trail และส่งอีเมลแจ้งเตือนทุกสถานะ
          </p>

          <div className="mt-8 space-y-4">
            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-xl p-4">
              <GitBranch className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">Intra &amp; Cross-Department Routing</div>
                <div className="text-xs text-blue-200/75 mt-0.5">
                  รองรับเงื่อนไขวงเงินและการส่งกลับแก้ไข (Return for Revision) พร้อมเก็บประวัติทุก Revision
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-xl p-4">
              <Mail className="w-5 h-5 text-indigo-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">Scoped Email Notifications</div>
                <div className="text-xs text-blue-200/75 mt-0.5">
                  แจ้งเตือนเฉพาะผู้ร้องขอ + ผู้อนุมัติที่ผ่านมือแล้ว + ผู้อนุมัติขั้นถัดไปแบบ Real-time
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-xl p-4">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold">RBAC + Org-Based Authorization</div>
                <div className="text-xs text-blue-200/75 mt-0.5">
                  ควบคุมสิทธิ์การเข้าถึงและการอนุมัติอย่างเข้มงวดที่ฝั่ง Backend ทุกขั้นตอน
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/10 text-xs text-blue-200/60 flex items-center justify-between">
          <span>FastAPI + Next.js + PostgreSQL 16</span>
          <span>Phase 1 MVP</span>
        </div>
      </div>

      {/* Right Login & Quick Switch Panel */}
      <div className="flex-1 p-6 sm:p-10 lg:p-12 flex items-center justify-center">
        <div className="w-full max-w-2xl space-y-6">
          {/* Standard Login Card */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-slate-900">เข้าสู่ระบบพนักงาน</h2>
            <p className="text-sm text-slate-500 mt-1">
              กรอกบัญชีผู้ใช้ หรือเลือกบัญชีพนักงานจำลองด้านล่างเพื่อทดสอบ Flow ทันที
            </p>

            {error && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    title={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-lg transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm shadow-sm flex items-center justify-center gap-2 transition"
                >
                  <span>{loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Quick Switch Demo Accounts */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 p-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Quick Switch — บัญชีจำลองสำหรับทดสอบ (Mock Data)
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                pass: password123
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {demoUsers.map((u) => (
                <button
                  key={u.username}
                  type="button"
                  disabled={loading}
                  onClick={() => performLogin(u.username, "password123")}
                  className="group text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition flex items-center gap-3"
                >
                  <Avatar name={u.full_name} department={u.department_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-xs text-slate-900 truncate group-hover:text-indigo-800">
                        {u.full_name}
                      </span>
                      <span className="text-[10px] font-mono text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded shrink-0">
                        {u.username}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 truncate mt-0.5">{u.position_title}</div>
                    <div className="text-[10px] text-slate-400 truncate">{u.department_name}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
