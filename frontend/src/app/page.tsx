"use client";

import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FilePlus2,
  Filter,
  Inbox,
  RotateCcw,
  Search,
  Send,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { PriorityBadge, StatusBadge } from "@/components/StatusBadge";
import { api, getStoredToken, getStoredUser } from "@/lib/api";
import type { DashboardSummaryOut, RequestSummaryOut, UserProfile } from "@/lib/types";

type ScopeTab = "pending_approval" | "mine" | "all";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [summary, setSummary] = useState<DashboardSummaryOut | null>(null);
  const [requests, setRequests] = useState<RequestSummaryOut[]>([]);
  const [activeTab, setActiveTab] = useState<ScopeTab>("pending_approval");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [docTypeFilter, setDocTypeFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login");
      return;
    }
    setUser(getStoredUser());

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [sumRes, reqRes] = await Promise.all([
          api.dashboardSummary(),
          api.listRequests(activeTab),
        ]);
        setSummary(sumRes);
        setRequests(reqRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูล Dashboard ได้");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [activeTab, router]);

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (docTypeFilter !== "ALL" && r.document_type_code !== docTypeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          r.request_no.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.requester.full_name.toLowerCase().includes(q) ||
          r.document_type_name.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [requests, searchQuery, statusFilter, docTypeFilter]);

  const kpiCards = [
    {
      label: "รออนุมัติจากฉัน",
      value: summary?.pending_my_approval ?? 0,
      icon: Inbox,
      accent: "border-l-amber-500",
      iconBg: "bg-amber-50 text-amber-600",
      onClick: () => {
        setActiveTab("pending_approval");
        setStatusFilter("ALL");
      },
    },
    {
      label: "คำร้องฉัน (กำลังพิจารณา)",
      value: summary?.my_in_review ?? 0,
      icon: Clock,
      accent: "border-l-blue-600",
      iconBg: "bg-blue-50 text-blue-600",
      onClick: () => {
        setActiveTab("mine");
        setStatusFilter("IN_REVIEW");
      },
    },
    {
      label: "ถูกส่งกลับแก้ไข",
      value: summary?.my_returned ?? 0,
      icon: RotateCcw,
      accent: "border-l-purple-600",
      iconBg: "bg-purple-50 text-purple-600",
      onClick: () => {
        setActiveTab("mine");
        setStatusFilter("RETURNED");
      },
    },
    {
      label: "อนุมัติแล้ว",
      value: summary?.my_approved ?? 0,
      icon: CheckCircle2,
      accent: "border-l-emerald-600",
      iconBg: "bg-emerald-50 text-emerald-600",
      onClick: () => {
        setActiveTab("mine");
        setStatusFilter("APPROVED");
      },
    },
    {
      label: "ปฏิเสธ",
      value: summary?.my_rejected ?? 0,
      icon: XCircle,
      accent: "border-l-rose-500",
      iconBg: "bg-rose-50 text-rose-600",
      onClick: () => {
        setActiveTab("mine");
        setStatusFilter("REJECTED");
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-800 rounded-2xl p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-blue-200">
            {user?.employee.department_name || "Enterprise Workflow Portal"}
          </div>
          <h1 className="text-2xl font-bold mt-0.5 tracking-tight">
            สวัสดีคุณ {user?.employee.full_name || "..."}
          </h1>
          <p className="text-sm text-blue-100/85 mt-1">
            ตรวจสอบรายการรออนุมัติ ติดตามสถานะคำร้อง และส่งเอกสารขออนุมัติได้จากที่นี่
          </p>
        </div>
        <Link
          href="/requests/new"
          className="inline-flex items-center justify-center gap-2 bg-white text-blue-900 hover:bg-blue-50 text-sm font-bold px-5 py-2.5 rounded-xl shadow-sm transition shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>สร้างคำร้องใหม่</span>
        </Link>
      </div>

      {/* Interactive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className={`text-left bg-white rounded-xl border border-slate-200/90 border-l-4 ${card.accent} p-4 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500 leading-tight">{card.label}</span>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-3xl font-bold text-slate-900 mt-2">{card.value}</div>
            </button>
          );
        })}
      </div>

      {/* Requests Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        {/* Tabs + Search/Filter Toolbar */}
        <div className="border-b border-slate-200 px-5 pt-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex gap-1 overflow-x-auto">
            {(
              [
                ["pending_approval", "งานรออนุมัติของฉัน", Inbox],
                ["mine", "คำร้องที่ฉันส่ง", Send],
                ["all", "ทั้งหมดที่เกี่ยวข้อง", Filter],
              ] as [ScopeTab, string, React.ComponentType<{ className?: string }>][]
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                onClick={() => {
                  setActiveTab(key);
                  setStatusFilter("ALL");
                }}
                className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition ${
                  activeTab === key
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                {key === "pending_approval" && (summary?.pending_my_approval ?? 0) > 0 && (
                  <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full">
                    {summary?.pending_my_approval}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-3 lg:pb-2">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเลขที่ / หัวข้อ / ผู้ขอ..."
                className="w-full sm:w-56 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={docTypeFilter}
              onChange={(e) => setDocTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">ทุกประเภทเอกสาร</option>
              <option value="LEAVE_OT">Leave / OT</option>
              <option value="SAP_AUTH">SAP Authorization</option>
              <option value="PURCHASE_REQ">Purchase Requisition</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">ทุกสถานะ</option>
              <option value="IN_REVIEW">รออนุมัติ</option>
              <option value="RETURNED">ส่งกลับแก้ไข</option>
              <option value="APPROVED">อนุมัติแล้ว</option>
              <option value="REJECTED">ปฏิเสธ</option>
              <option value="DRAFT">ฉบับร่าง</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
          </div>
        </div>

        {error && <div className="p-4 text-sm text-rose-600 bg-rose-50">{error}</div>}

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
              <Inbox className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">ไม่พบรายการคำร้องในหมวดนี้</h3>
            <p className="text-xs text-slate-500 mt-1">
              ลองเปลี่ยนตัวกรอง หรือสร้างคำร้องใหม่เพื่อเริ่มทดสอบสายการอนุมัติ
            </p>
            <Link
              href="/requests/new"
              className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>สร้างคำร้องใหม่</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50/80 text-left text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">เลขที่คำร้อง</th>
                  <th className="px-5 py-3">หัวข้อ / ประเภทเอกสาร</th>
                  <th className="px-5 py-3">ผู้ร้องขอ</th>
                  <th className="px-5 py-3">ผู้รออนุมัติปัจจุบัน</th>
                  <th className="px-5 py-3">สถานะ</th>
                  <th className="px-5 py-3 text-right">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequests.map((r) => (
                  <tr key={r.id} className="hover:bg-indigo-50/30 transition">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-indigo-800">{r.request_no}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <PriorityBadge priority={r.priority} />
                        {r.revision_no > 1 && (
                          <span className="text-[10px] font-semibold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded">
                            Rev.{r.revision_no}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/requests/${r.id}`}
                        className="font-semibold text-slate-900 hover:text-indigo-700 transition"
                      >
                        {r.title}
                      </Link>
                      <div className="text-xs text-slate-500 mt-0.5">{r.document_type_name}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={r.requester.full_name}
                          department={r.requester.department_name}
                          size="sm"
                        />
                        <div>
                          <div className="text-xs font-semibold text-slate-800">{r.requester.full_name}</div>
                          <div className="text-[11px] text-slate-400">{r.requester.department_name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      {r.current_approver ? (
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                          <div>
                            <div className="text-xs font-medium text-slate-800">
                              {r.current_approver.full_name}
                            </div>
                            <div className="text-[11px] text-slate-400">ขั้นที่ {r.current_step_order}</div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <Link
                        href={`/requests/${r.id}`}
                        className="inline-flex items-center gap-1 text-indigo-700 hover:text-indigo-900 font-semibold text-xs bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition"
                      >
                        <span>เปิดดู</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
