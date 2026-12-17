"use client";

import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  History,
  Paperclip,
  RotateCcw,
  Send,
  ShieldAlert,
  Upload,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useApp } from "@/components/AppContext";
import { Avatar } from "@/components/Avatar";
import { ConfirmModal } from "@/components/ConfirmModal";
import { DocumentFormFields } from "@/components/DocumentFormFields";
import { PriorityBadge, StatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/ToastProvider";
import { api, getStoredToken } from "@/lib/api";
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  FIELD_LABELS_TH,
  formatFieldValue,
  getDefaultFormData,
  MAX_ATTACHMENT_BYTES,
} from "@/lib/formConfig";
import type { RequestDetailOut } from "@/lib/types";

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();
  const { refreshSummary } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestId = params.id;

  const [req, setReq] = useState<RequestDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [actionComment, setActionComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  // Structured Edit mode for DRAFT or RETURNED
  const [editTitle, setEditTitle] = useState("");
  const [editFormData, setEditFormData] = useState<Record<string, unknown>>({});
  const [isEditing, setIsEditing] = useState(false);

  const loadRequest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRequest(requestId);
      setReq(data);
      setEditTitle(data.title);
      setEditFormData({
        ...getDefaultFormData(data.document_type_code),
        ...(data.form_data || {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดรายละเอียดคำร้องได้");
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login");
      return;
    }
    loadRequest();
  }, [loadRequest, router]);

  const handleAction = async (type: "approve" | "reject" | "return" | "cancel" | "submit") => {
    if (!req) return;
    if ((type === "reject" || type === "return") && !actionComment.trim()) {
      setError("กรุณาระบุเหตุผลก่อนกดปฏิเสธหรือส่งกลับแก้ไข");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let updated: RequestDetailOut;
      if (type === "approve") {
        updated = await api.approveRequest(req.id, actionComment, req.version_lock);
        showToast("อนุมัติคำร้องเรียบร้อยแล้ว และกำลังส่งอีเมลแจ้งเตือน", "success");
      } else if (type === "reject") {
        updated = await api.rejectRequest(req.id, actionComment, req.version_lock);
        showToast("ปฏิเสธคำร้องเรียบร้อยแล้ว", "info");
      } else if (type === "return") {
        updated = await api.returnRequest(req.id, actionComment, req.version_lock);
        showToast("ส่งคำร้องกลับให้ผู้ร้องขอแก้ไขเรียบร้อยแล้ว", "info");
      } else if (type === "cancel") {
        updated = await api.cancelRequest(req.id, actionComment);
        showToast("ยกเลิกคำร้องเรียบร้อยแล้ว", "info");
      } else {
        updated = await api.submitRequest(req.id);
        showToast("ส่งคำร้องเข้าสู่สายอนุมัติเรียบร้อยแล้ว", "success");
      }
      setReq(updated);
      setEditTitle(updated.title);
      setEditFormData({
        ...getDefaultFormData(updated.document_type_code),
        ...(updated.form_data || {}),
      });
      setActionComment("");
      setIsEditing(false);
      setCancelModalOpen(false);
      await refreshSummary();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "ดำเนินการไม่สำเร็จ";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditAndResubmit = async (andSubmit: boolean) => {
    if (!req) return;
    if (!editTitle.trim()) {
      setError("กรุณาระบุหัวข้อคำร้อง");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let updated = await api.updateRequest(req.id, {
        title: editTitle.trim(),
        priority: req.priority,
        form_data: editFormData,
      });
      if (andSubmit) {
        updated = await api.submitRequest(req.id);
        showToast(`บันทึกและส่งคำร้องเข้าสายอนุมัติใหม่ (Revision ${updated.revision_no}) แล้ว`, "success");
      } else {
        showToast("บันทึกการแก้ไขเรียบร้อยแล้ว", "success");
      }
      setReq(updated);
      setIsEditing(false);
      await refreshSummary();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "บันทึกการแก้ไขไม่สำเร็จ";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !req) return;

    const dotIdx = file.name.lastIndexOf(".");
    const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
    if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
      showToast(`ไม่รองรับไฟล์ประเภท "${ext || file.name}"`, "error");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      showToast(`ไฟล์ "${file.name}" มีขนาดเกิน 10 MB`, "error");
      return;
    }
    if (file.size === 0) {
      showToast(`ไฟล์ "${file.name}" ไม่มีข้อมูล`, "error");
      return;
    }

    setUploadingFile(true);
    try {
      const uploaded = await api.uploadAttachment(req.id, file);
      setReq((prev) =>
        prev ? { ...prev, attachments: [...prev.attachments, uploaded] } : prev
      );
      showToast(`อัปโหลดไฟล์ "${uploaded.file_name}" เรียบร้อยแล้ว`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "อัปโหลดไฟล์ไม่สำเร็จ", "error");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleDownloadAttachment = async (attachmentId: string, fileName: string) => {
    setDownloadingId(attachmentId);
    try {
      await api.downloadAttachment(attachmentId, fileName);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ดาวน์โหลดไฟล์ไม่สำเร็จ", "error");
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="h-80 rounded-2xl bg-slate-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!req) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
        <p className="text-rose-600 text-sm font-medium mb-4">{error || "ไม่พบคำร้องนี้"}</p>
        <Link href="/" className="text-indigo-700 text-sm font-semibold underline">
          กลับหน้า Dashboard
        </Link>
      </div>
    );
  }

  const revisions = Array.from(new Set(req.approval_steps.map((s) => s.revision_no))).sort((a, b) => b - a);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับหน้า Dashboard</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-indigo-800 bg-indigo-50 px-2.5 py-0.5 rounded-lg">
                {req.request_no}
              </span>
              <StatusBadge status={req.status} />
              <PriorityBadge priority={req.priority} />
              <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                Revision {req.revision_no}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">{req.title}</h1>
            <p className="text-xs text-slate-500 mt-1">{req.document_type_name}</p>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 shrink-0">
            <Avatar
              name={req.requester.full_name}
              department={req.requester.department_name}
              size="md"
            />
            <div className="text-xs">
              <div className="text-slate-400">ผู้ร้องขอ</div>
              <div className="font-bold text-slate-900">{req.requester.full_name}</div>
              <div className="text-slate-500">{req.requester.department_name}</div>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {/* Returned Banner for Requester */}
      {req.status === "RETURNED" && req.can_edit && !isEditing && (
        <div className="bg-purple-50 border border-purple-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <RotateCcw className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-purple-950">คำร้องนี้ถูกส่งกลับเพื่อแก้ไข (Return for Revision)</h3>
              <p className="text-xs text-purple-800 mt-0.5">
                กรุณาตรวจสอบเหตุผลจากผู้อนุมัติในสายการอนุมัติ แล้วแก้ไขข้อมูลเพื่อส่งอนุมัติใหม่อีกครั้ง
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsEditing(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold shrink-0 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>แก้ไขคำร้องเดี๋ยวนี้</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Details, Approver Actions, Audit Trail */}
        <div className="lg:col-span-2 space-y-6">
          {/* Request Details / Edit Form */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">รายละเอียดคำร้อง</h2>
              {req.can_edit && !isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>แก้ไขคำร้อง</span>
                </button>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">หัวข้อคำร้อง</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <DocumentFormFields
                  docCode={req.document_type_code}
                  formData={editFormData}
                  onChange={(k, v) => setEditFormData((prev) => ({ ...prev, [k]: v }))}
                />
                <div className="flex flex-wrap gap-2.5 justify-end pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-50 rounded-xl"
                  >
                    ยกเลิก
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleSaveEditAndResubmit(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl"
                  >
                    บันทึกการแก้ไข
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleSaveEditAndResubmit(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 rounded-xl shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>บันทึกและส่งเข้าสายอนุมัติใหม่</span>
                  </button>
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                {Object.entries(req.form_data).map(([key, val]) => (
                  <div key={key} className="bg-slate-50/90 rounded-xl p-3.5 border border-slate-200/70">
                    <dt className="text-[11px] font-semibold text-slate-500">
                      {FIELD_LABELS_TH[key] || key}
                    </dt>
                    <dd className="text-slate-900 font-semibold mt-1 break-words">
                      {formatFieldValue(key, val)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {req.can_edit && !isEditing && (
              <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end">
                <button
                  disabled={busy}
                  onClick={() => handleAction("submit")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white text-xs font-semibold rounded-xl shadow-sm transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {req.status === "RETURNED" ? "ส่งเข้าสายอนุมัติใหม่ (Resubmit)" : "ส่งคำร้อง (Submit)"}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Attachments Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">
                  เอกสารแนบ ({req.attachments.length})
                </h2>
              </div>
              {req.can_edit && (
                <>
                  <button
                    type="button"
                    disabled={uploadingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 px-3 py-1.5 rounded-lg transition"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingFile ? "กำลังอัปโหลด..." : "อัปโหลดไฟล์แนบ"}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALLOWED_ATTACHMENT_EXTENSIONS.join(",")}
                    onChange={handleUploadAttachment}
                    className="hidden"
                  />
                </>
              )}
            </div>

            {req.attachments.length === 0 ? (
              <p className="text-xs text-slate-500">
                ยังไม่มีเอกสารแนบในคำร้องนี้
                {req.can_edit ? " (สามารถแนบไฟล์ PDF, รูปภาพ, Excel, Word หรือ TXT ขนาดไม่เกิน 10 MB ได้)" : ""}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                {req.attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50/50 hover:bg-slate-50 transition text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <Paperclip className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{att.file_name}</div>
                        <div className="text-[11px] text-slate-400">
                          อัปโหลดเมื่อ {new Date(att.uploaded_at).toLocaleString("th-TH")}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingId === att.id}
                      onClick={() => handleDownloadAttachment(att.id, att.file_name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-slate-700 font-semibold shrink-0 disabled:opacity-50 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingId === att.id ? "กำลังโหลด..." : "ดาวน์โหลด"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Approver Action Card */}
          {req.can_approve && (
            <div className="bg-gradient-to-br from-amber-50 to-orange-50/60 rounded-2xl border border-amber-200 p-6 space-y-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-amber-950">ดำเนินการอนุมัติ (Action Required)</h2>
                  <p className="text-xs text-amber-800 mt-0.5">
                    คุณคือผู้อนุมัติในขั้นที่ {req.current_step_order} สามารถอนุมัติ ส่งกลับให้แก้ไข หรือปฏิเสธได้
                  </p>
                </div>
              </div>
              <textarea
                rows={3}
                value={actionComment}
                onChange={(e) => setActionComment(e.target.value)}
                placeholder="ระบุหมายเหตุ / เหตุผลประกอบการพิจารณา (บังคับกรอกหากกดส่งกลับแก้ไข หรือปฏิเสธ)"
                className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <div className="flex flex-wrap gap-2.5">
                <button
                  disabled={busy}
                  onClick={() => handleAction("approve")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>อนุมัติ (Approve)</span>
                </button>
                <button
                  disabled={busy}
                  onClick={() => handleAction("return")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold shadow-sm transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>ส่งกลับแก้ไข (Return)</span>
                </button>
                <button
                  disabled={busy}
                  onClick={() => handleAction("reject")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm transition"
                >
                  <XCircle className="w-4 h-4" />
                  <span>ปฏิเสธ (Reject)</span>
                </button>
              </div>
            </div>
          )}

          {/* Requester Cancel */}
          {req.can_cancel && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={() => setCancelModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs text-rose-700 hover:text-rose-900 font-semibold px-3 py-1.5 rounded-lg hover:bg-rose-50 transition"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>ยกเลิกคำร้องนี้ (Cancel Request)</span>
              </button>
            </div>
          )}

          {/* Audit Trail Timeline */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6">
            <div className="flex items-center gap-2 mb-5">
              <History className="w-4 h-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">ประวัติการดำเนินการ (Audit Trail)</h2>
            </div>
            <ol className="relative space-y-4 border-l-2 border-indigo-100 pl-5">
              {req.audit_logs.map((log) => (
                <li key={log.id} className="relative text-xs">
                  <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-indigo-500 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{log.action}</span>
                    <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                      {log.from_status || "NEW"} → {log.to_status}
                    </span>
                    <span className="text-slate-400">
                      {new Date(log.created_at).toLocaleString("th-TH")}
                    </span>
                  </div>
                  <div className="text-slate-600 mt-1">
                    โดย <strong>{log.actor.full_name}</strong> ({log.actor.position_title})
                  </div>
                  {log.comment && (
                    <div className="mt-1.5 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 text-slate-700">
                      {log.comment}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Right Column: Visual Workflow Stepper */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 h-fit space-y-6 min-w-0">
          <h2 className="text-base font-bold text-slate-900">สายการอนุมัติ (Workflow Stepper)</h2>
          {revisions.length === 0 ? (
            <p className="text-xs text-slate-500">คำร้องยังอยู่ในสถานะฉบับร่าง (Draft)</p>
          ) : (
            revisions.map((rev) => {
              const steps = req.approval_steps.filter((s) => s.revision_no === rev);
              const isCurrentRev = rev === req.revision_no;
              return (
                <div key={rev} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                      Revision {rev}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {isCurrentRev ? "รอบปัจจุบัน" : "ประวัติรอบก่อนหน้า"}
                    </span>
                  </div>

                  <ol className="relative space-y-4 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                    {steps.map((s) => {
                      const isActiveStep =
                        isCurrentRev &&
                        req.status === "IN_REVIEW" &&
                        req.current_step_order === s.step_order &&
                        s.status === "PENDING";

                      const dotStyle =
                        s.status === "APPROVED"
                          ? "bg-emerald-600 text-white"
                          : s.status === "REJECTED"
                            ? "bg-rose-600 text-white"
                            : s.status === "RETURNED"
                              ? "bg-purple-600 text-white"
                              : isActiveStep
                                ? "bg-amber-500 text-white ring-4 ring-amber-100"
                                : "bg-slate-200 text-slate-600";

                      return (
                        <li key={s.id} className="relative flex items-start gap-3.5">
                          <div
                            className={`relative z-10 w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 shadow-sm ${dotStyle}`}
                          >
                            {s.status === "APPROVED" ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : s.status === "REJECTED" ? (
                              <XCircle className="w-4 h-4" />
                            ) : s.status === "RETURNED" ? (
                              <RotateCcw className="w-4 h-4" />
                            ) : isActiveStep ? (
                              <Clock className="w-4 h-4 animate-pulse" />
                            ) : (
                              s.step_order
                            )}
                          </div>

                          <div
                            className={`flex-1 min-w-0 rounded-xl border p-3 text-xs ${
                              isActiveStep
                                ? "bg-amber-50/70 border-amber-300 shadow-sm"
                                : s.status === "APPROVED"
                                  ? "bg-emerald-50/40 border-emerald-200/80"
                                  : s.status === "REJECTED"
                                    ? "bg-rose-50/50 border-rose-200"
                                    : s.status === "RETURNED"
                                      ? "bg-purple-50/50 border-purple-200"
                                      : "bg-slate-50 border-slate-200/80"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">{s.step_name}</span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                              <Avatar
                                name={s.assigned_approver.full_name}
                                department={s.assigned_approver.department_name}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-800 truncate">
                                  {s.assigned_approver.full_name}
                                </div>
                                <div className="text-[11px] text-slate-500 break-words leading-snug">
                                  {s.assigned_approver.position_title}
                                </div>
                              </div>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <StatusBadge status={s.status} />
                              {s.acted_at && (
                                <span className="text-[10px] text-slate-400">
                                  {new Date(s.acted_at).toLocaleDateString("th-TH")}
                                </span>
                              )}
                            </div>
                            {s.comment && (
                              <div className="mt-2 bg-white/80 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-slate-700 italic">
                                &ldquo;{s.comment}&rdquo;
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              );
            })
          )}
        </div>
      </div>
      <ConfirmModal
        open={cancelModalOpen}
        title="ยืนยันการยกเลิกคำร้อง"
        description={`คุณต้องการยกเลิกคำร้อง ${req.request_no} (${req.title}) ใช่หรือไม่? เมื่อยกเลิกแล้วจะไม่สามารถย้อนกลับได้`}
        confirmLabel="ยืนยันยกเลิกคำร้อง"
        cancelLabel="กลับไปก่อน"
        variant="danger"
        busy={busy}
        onConfirm={() => handleAction("cancel")}
        onCancel={() => setCancelModalOpen(false)}
      />
    </div>
  );
}
