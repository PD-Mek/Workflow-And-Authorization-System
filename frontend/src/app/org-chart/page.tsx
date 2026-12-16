"use client";

import { Building2, Crown, Mail, Network } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { api, getStoredToken } from "@/lib/api";
import { getDeptTheme } from "@/lib/formConfig";
import type { DepartmentNode } from "@/lib/types";

function DeptCard({ node, depth = 0 }: { node: DepartmentNode; depth?: number }) {
  const theme = getDeptTheme(node.code);

  return (
    <div className={depth > 0 ? "ml-4 sm:ml-8 mt-5 border-l-2 border-indigo-200 pl-4 sm:pl-6 relative" : ""}>
      {depth > 0 && (
        <span className="absolute -left-[2px] top-8 w-4 sm:w-6 h-0.5 bg-indigo-200" />
      )}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        <div className={`px-5 py-3.5 border-b ${theme.border} ${theme.bg} flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <Building2 className={`w-4 h-4 ${theme.text}`} />
            <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded bg-white/80 ${theme.text}`}>
              {node.code}
            </span>
            <h2 className="text-base font-bold text-slate-900">{node.name}</h2>
          </div>

          {node.head_employee && (
            <div className="inline-flex items-center gap-1.5 text-xs bg-white/90 border border-slate-200/80 px-3 py-1 rounded-full text-slate-700 shadow-sm">
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              <span>หัวหน้าแผนก:</span>
              <strong className="text-slate-900">{node.head_employee.full_name}</strong>
            </div>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {node.employees.map((emp) => {
            const isHead = node.head_employee?.id === emp.id;
            return (
              <div
                key={emp.id}
                className={`p-3.5 rounded-xl border flex items-start gap-3 transition ${
                  isHead
                    ? "bg-indigo-50/40 border-indigo-200"
                    : "bg-slate-50/70 border-slate-200/80 hover:border-slate-300"
                }`}
              >
                <Avatar name={emp.full_name} department={node.code} size="md" />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-900 truncate">{emp.full_name}</span>
                    {isHead && (
                      <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded shrink-0">
                        Head
                      </span>
                    )}
                  </div>
                  <div className="text-slate-600 mt-0.5 truncate">{emp.position_title}</div>
                  <div className="text-slate-400 font-mono text-[11px] mt-1 flex items-center gap-1 truncate">
                    <Mail className="w-3 h-3 shrink-0" />
                    <span className="truncate">{emp.email}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {node.children.map((child) => (
        <DeptCard key={child.id} node={child} depth={depth + 1} />
      ))}
    </div>
  );
}

export default function OrgChartPage() {
  const router = useRouter();
  const [tree, setTree] = useState<DepartmentNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login");
      return;
    }
    api
      .orgChart()
      .then(setTree)
      .finally(() => setLoading(false));
  }, [router]);

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
          <Network className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">โครงสร้างองค์กร (Organization Chart)</h1>
          <p className="text-sm text-slate-500">
            ข้อมูลจำลองแผนกและสายบังคับบัญชา (Mock Data) ที่ Workflow Engine ใช้คำนวณตัวผู้อนุมัติอัตโนมัติ
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          {tree.map((root) => (
            <DeptCard key={root.id} node={root} />
          ))}
        </div>
      )}
    </div>
  );
}
