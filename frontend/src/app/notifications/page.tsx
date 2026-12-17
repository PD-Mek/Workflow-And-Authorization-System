"use client";

import { ExternalLink, Mail, MailCheck, MailX, RefreshCw, RotateCcw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { StatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/ToastProvider";
import { api, getStoredToken } from "@/lib/api";
import type { NotificationLogOut } from "@/lib/types";

export default function NotificationLogsPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [logs, setLogs] = useState<NotificationLogOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [retryingAll, setRetryingAll] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.notificationLogs();
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดประวัติอีเมลได้");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login");
      return;
    }
    loadLogs();
  }, [loadLogs, router]);

  const handleResend = async (log: NotificationLogOut) => {
    setResendingId(log.id);
    try {
      const updated = await api.resendNotificationLog(log.id);
      setLogs((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (updated.status === "SENT") {
        showToast(`ส่งอีเมลไปยัง ${updated.recipient_email} ซ้ำเรียบร้อยแล้ว`, "success");
      } else {
        showToast(
          `ส่งอีเมลไปยัง ${updated.recipient_email} ไม่สำเร็จ: ${updated.error_message || "SMTP error"}`,
          "error"
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ส่งอีเมลซ้ำไม่สำเร็จ", "error");
    } finally {
      setResendingId(null);
    }
  };

  const handleRetryAllFailed = async () => {
    setRetryingAll(true);
    try {
      const results = await api.retryFailedNotifications();
      const updatedById = new Map(results.map((r) => [r.id, r]));
      setLogs((prev) => prev.map((item) => updatedById.get(item.id) || item));
      const successCount = results.filter((r) => r.status === "SENT").length;
      const stillFailed = results.length - successCount;
      if (stillFailed === 0) {
        showToast(`ส่งอีเมลที่ล้มเหลวซ้ำสำเร็จทั้งหมด ${successCount} รายการ`, "success");
      } else {
        showToast(
          `ส่งซ้ำสำเร็จ ${successCount} รายการ, ยังไม่สำเร็จ ${stillFailed} รายการ`,
          "info"
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ส่งอีเมลที่ล้มเหลวซ้ำไม่สำเร็จ", "error");
    } finally {
      setRetryingAll(false);
    }
  };

  const sentCount = logs.filter((l) => l.status === "SENT").length;
  const failedCount = logs.filter((l) => l.status === "FAILED").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">ประวัติการแจ้งเตือนอีเมล (Email Logs)</h1>
            <p className="text-sm text-slate-500">
              ส่งเฉพาะผู้ร้องขอ + ผู้อนุมัติที่ผ่านมือแล้ว + ผู้อนุมัติขั้นถัดไป (Scoped Notification)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {failedCount > 0 && (
            <button
              type="button"
              disabled={retryingAll}
              onClick={handleRetryAllFailed}
              className="inline-flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-sm transition"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${retryingAll ? "animate-spin" : ""}`} />
              <span>
                {retryingAll ? "กำลังส่งซ้ำ..." : `ส่งซ้ำที่ล้มเหลวทั้งหมด (${failedCount})`}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={loadLogs}
            className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-sm transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>รีเฟรช</span>
          </button>
          <a
            href="http://localhost:8025"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-sm transition"
          >
            <span>เปิด Mailpit Inbox (localhost:8025)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">อีเมลทั้งหมด</div>
            <div className="text-2xl font-bold text-slate-900">{logs.length}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">ส่งสำเร็จ (Sent)</div>
            <div className="text-2xl font-bold text-emerald-700">{sentCount}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <MailX className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500 font-medium">ส่งไม่สำเร็จ (Failed)</div>
            <div className="text-2xl font-bold text-rose-700">{failedCount}</div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            ยังไม่มีประวัติการส่งอีเมล (ลองส่งคำร้องหรือกดอนุมัติเพื่อทดสอบระบบแจ้งเตือน)
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50/80 text-left font-bold text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">เวลา</th>
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">ผู้รับ (Email)</th>
                  <th className="px-5 py-3">บทบาทผู้รับ</th>
                  <th className="px-5 py-3">หัวข้ออีเมล</th>
                  <th className="px-5 py-3">สถานะ</th>
                  <th className="px-5 py-3 text-right">ดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const isResending = resendingId === log.id;
                  const isFailed = log.status === "FAILED";
                  return (
                    <tr key={log.id} className="hover:bg-indigo-50/30 transition">
                      <td className="px-5 py-3 whitespace-nowrap text-slate-500">
                        {new Date(log.sent_at).toLocaleString("th-TH")}
                      </td>
                      <td className="px-5 py-3 font-mono font-bold text-slate-800">{log.event_type}</td>
                      <td className="px-5 py-3 font-mono text-indigo-700">{log.recipient_email}</td>
                      <td className="px-5 py-3">
                        <span className="inline-flex px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          {log.recipient_role}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-900 font-medium">
                        <div>{log.subject}</div>
                        {isFailed && log.error_message && (
                          <div className="text-[11px] text-rose-600 mt-0.5 break-words">
                            สาเหตุ: {log.error_message}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={log.status} />
                          {log.retry_count > 0 && (
                            <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                              ส่งซ้ำ {log.retry_count}x
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isResending || retryingAll}
                          onClick={() => handleResend(log)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-xs transition disabled:opacity-50 ${
                            isFailed
                              ? "bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                              : "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70"
                          }`}
                        >
                          {isResending ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>{isResending ? "กำลังส่ง..." : isFailed ? "ลองส่งใหม่" : "ส่งซ้ำ"}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
