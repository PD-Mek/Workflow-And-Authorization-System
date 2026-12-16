"use client";

import { ArrowLeft, GitBranch, Save, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { DocumentFormFields } from "@/components/DocumentFormFields";
import { useToast } from "@/components/ToastProvider";
import { api, getStoredToken } from "@/lib/api";
import type { DocumentTypeOut, WorkflowPreviewResponse } from "@/lib/types";

export default function NewRequestPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [docTypes, setDocTypes] = useState<DocumentTypeOut[]>([]);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("NORMAL");
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [preview, setPreview] = useState<WorkflowPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login");
      return;
    }
    api.documentTypes().then((list) => {
      setDocTypes(list);
      if (list.length > 0) {
        setSelectedDocId(list[0].id);
      }
    });
  }, [router]);

  const selectedDoc = docTypes.find((d) => d.id === selectedDocId);

  useEffect(() => {
    if (!selectedDocId) return;
    setPreviewError(null);
    api
      .previewWorkflow(selectedDocId, formData)
      .then(setPreview)
      .catch((err) => {
        setPreview(null);
        setPreviewError(err instanceof Error ? err.message : "ไม่สามารถคำนวณสายอนุมัติได้");
      });
  }, [selectedDocId, formData]);

  const setField = (key: string, value: string | number) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (submitImmediately: boolean) => {
    if (!selectedDocId || !title.trim()) {
      setError("กรุณาระบุหัวข้อคำร้อง");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createRequest({
        document_type_id: selectedDocId,
        title: title.trim(),
        priority,
        form_data: formData,
        submit_immediately: submitImmediately,
      });
      showToast(
        submitImmediately
          ? `ส่งคำร้อง ${created.request_no} เข้าสู่สายอนุมัติเรียบร้อยแล้ว`
          : `บันทึกฉบับร่าง ${created.request_no} เรียบร้อยแล้ว`,
        "success"
      );
      router.push(`/requests/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "สร้างคำร้องไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-900 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>กลับหน้า Dashboard</span>
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">สร้างคำร้องขออนุมัติใหม่</h1>
          <p className="text-sm text-slate-500">
            เลือกประเภทเอกสาร กรอกรายละเอียด และตรวจสอบสายอนุมัติที่คำนวณจาก Org Chart แบบ Real-time
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {/* Document Type Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {docTypes.map((d) => {
          const active = d.id === selectedDocId;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedDocId(d.id);
                setFormData({});
              }}
              className={`text-left p-4 rounded-2xl border-2 transition-all ${
                active
                  ? "border-indigo-600 bg-indigo-50/60 shadow-sm"
                  : "border-slate-200 bg-white hover:border-indigo-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                    active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {d.code}
                </span>
              </div>
              <div className="text-sm font-bold text-slate-900 mt-2 leading-snug">{d.name}</div>
              <div className="text-xs text-slate-500 mt-1 line-clamp-2">{d.description}</div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form Card */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">หัวข้อคำร้อง *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ขอสิทธิ์ SAP MM01 หรือ ขอจัดซื้อเครื่องคอมพิวเตอร์"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">ความเร่งด่วน</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>

          <hr className="border-slate-100" />

          {selectedDoc && (
            <DocumentFormFields
              docCode={selectedDoc.code}
              formData={formData}
              onChange={setField}
            />
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-5 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold transition"
            >
              <Save className="w-4 h-4" />
              <span>บันทึกฉบับร่าง</span>
            </button>
            <button
              type="button"
              disabled={submitting || !preview}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 disabled:opacity-50 text-white text-sm font-semibold shadow-sm transition"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? "กำลังส่ง..." : "ส่งคำร้องเข้าสายอนุมัติ"}</span>
            </button>
          </div>
        </div>

        {/* Live Workflow Preview Sidebar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 h-fit space-y-4 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <GitBranch className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900">สายการอนุมัติล่วงหน้า</h2>
              <p className="text-[11px] text-slate-500">คำนวณอัตโนมัติจาก Org Chart</p>
            </div>
          </div>

          {previewError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
              {previewError}
            </div>
          )}

          {preview && (
            <div className="pt-2">
              <div
                className="inline-flex items-center gap-1.5 max-w-full text-[11px] font-medium text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full mb-4"
                title={preview.template_name}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate">{preview.template_name}</span>
              </div>
              <ol className="relative space-y-4 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-0.5 before:bg-indigo-100">
                {preview.steps.map((s) => (
                  <li key={s.step_order} className="relative flex items-start gap-3.5 pl-0">
                    <div className="relative z-10 w-8 h-8 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-sm ring-4 ring-white">
                      {s.step_order}
                    </div>
                    <div className="flex-1 min-w-0 bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs">
                      <div className="font-bold text-slate-900 break-words leading-snug">
                        {s.step_name}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <Avatar
                          name={s.approver.full_name}
                          department={s.approver.department_name}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="font-semibold text-slate-800 truncate"
                            title={s.approver.full_name}
                          >
                            {s.approver.full_name}
                          </div>
                          <div
                            className="text-[11px] text-slate-500 break-words leading-snug"
                            title={`${s.approver.position_title} • ${s.approver.department_name}`}
                          >
                            {s.approver.position_title} • {s.approver.department_name}
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
