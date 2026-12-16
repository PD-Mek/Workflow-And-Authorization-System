"use client";

import {
  Ban,
  CheckCircle2,
  Clock,
  FileEdit,
  MailCheck,
  MailX,
  RotateCcw,
  SkipForward,
  XCircle,
} from "lucide-react";

const STATUS_META: Record<
  string,
  { style: string; label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  DRAFT: {
    style: "bg-slate-100 text-slate-700 border-slate-200",
    label: "ฉบับร่าง",
    icon: FileEdit,
  },
  SUBMITTED: {
    style: "bg-blue-50 text-blue-700 border-blue-200",
    label: "ส่งแล้ว",
    icon: Clock,
  },
  IN_REVIEW: {
    style: "bg-amber-50 text-amber-800 border-amber-200",
    label: "รออนุมัติ",
    icon: Clock,
  },
  APPROVED: {
    style: "bg-emerald-50 text-emerald-700 border-emerald-200",
    label: "อนุมัติแล้ว",
    icon: CheckCircle2,
  },
  REJECTED: {
    style: "bg-rose-50 text-rose-700 border-rose-200",
    label: "ปฏิเสธ",
    icon: XCircle,
  },
  RETURNED: {
    style: "bg-purple-50 text-purple-700 border-purple-200",
    label: "ส่งกลับแก้ไข",
    icon: RotateCcw,
  },
  CANCELLED: {
    style: "bg-slate-100 text-slate-500 border-slate-200",
    label: "ยกเลิก",
    icon: Ban,
  },
  PENDING: {
    style: "bg-amber-50 text-amber-700 border-amber-200",
    label: "รอดำเนินการ",
    icon: Clock,
  },
  SKIPPED: {
    style: "bg-slate-50 text-slate-400 border-slate-200",
    label: "ข้ามขั้นตอน",
    icon: SkipForward,
  },
  SENT: {
    style: "bg-emerald-50 text-emerald-700 border-emerald-200",
    label: "ส่งสำเร็จ",
    icon: MailCheck,
  },
  FAILED: {
    style: "bg-rose-50 text-rose-700 border-rose-200",
    label: "ส่งไม่สำเร็จ",
    icon: MailX,
  },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] || {
    style: "bg-slate-100 text-slate-700 border-slate-200",
    label: status,
    icon: Clock,
  };
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.style}`}
    >
      <Icon className="w-3.5 h-3.5" />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    LOW: "bg-slate-100 text-slate-600",
    NORMAL: "bg-blue-50 text-blue-700",
    HIGH: "bg-orange-50 text-orange-700",
    URGENT: "bg-rose-100 text-rose-700",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
        styles[priority] || styles.NORMAL
      }`}
    >
      {priority}
    </span>
  );
}
