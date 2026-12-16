"use client";

import { Calendar, DollarSign, KeyRound } from "lucide-react";

interface Props {
  docCode: string;
  formData: Record<string, unknown>;
  onChange: (key: string, value: string | number) => void;
}

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition";
const labelClass = "block text-xs font-semibold text-slate-700 mb-1.5";

export function DocumentFormFields({ docCode, formData, onChange }: Props) {
  if (docCode === "LEAVE_OT") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-indigo-800">
          <Calendar className="w-4 h-4" />
          <h3 className="text-sm font-bold">รายละเอียดการลา / ขอทำงานล่วงเวลา (Intra-Department)</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>ประเภทย่อย</label>
            <select
              value={String(formData.request_subtype || "Annual Leave")}
              onChange={(e) => onChange("request_subtype", e.target.value)}
              className={inputClass}
            >
              <option value="Annual Leave">ลาพักร้อน (Annual Leave)</option>
              <option value="Sick Leave">ลาป่วย (Sick Leave)</option>
              <option value="Personal Leave">ลากิจ (Personal Leave)</option>
              <option value="Overtime (OT)">ขอทำงานล่วงเวลา (OT)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>จำนวนวัน / ชั่วโมง</label>
            <input
              type="text"
              value={String(formData.hours_or_days || "")}
              onChange={(e) => onChange("hours_or_days", e.target.value)}
              placeholder="เช่น 2 วัน หรือ 4 ชั่วโมง"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>วันที่เริ่มต้น</label>
            <input
              type="date"
              value={String(formData.start_date || "")}
              onChange={(e) => onChange("start_date", e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>วันที่สิ้นสุด</label>
            <input
              type="date"
              value={String(formData.end_date || "")}
              onChange={(e) => onChange("end_date", e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>เหตุผล</label>
          <textarea
            rows={3}
            value={String(formData.reason || "")}
            onChange={(e) => onChange("reason", e.target.value)}
            placeholder="ระบุรายละเอียดหรือเหตุผลการลา / ทำ OT"
            className={inputClass}
          />
        </div>
      </div>
    );
  }

  if (docCode === "SAP_AUTH") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-indigo-800">
          <KeyRound className="w-4 h-4" />
          <h3 className="text-sm font-bold">รายละเอียดคำร้องขอสิทธิ์ระบบ SAP (Cross-Department)</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>ระบบ SAP</label>
            <select
              value={String(formData.sap_system || "S/4HANA PRD")}
              onChange={(e) => onChange("sap_system", e.target.value)}
              className={inputClass}
            >
              <option value="S/4HANA PRD">SAP S/4HANA Production (PRD)</option>
              <option value="S/4HANA QAS">SAP S/4HANA Quality Assurance (QAS)</option>
              <option value="S/4HANA DEV">SAP S/4HANA Development (DEV)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>SAP User ID</label>
            <input
              type="text"
              value={String(formData.sap_user_id || "")}
              onChange={(e) => onChange("sap_user_id", e.target.value)}
              placeholder="เช่น KARN_OP01"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>Role / T-Code ที่ขอใช้งาน</label>
            <input
              type="text"
              value={String(formData.requested_roles || "")}
              onChange={(e) => onChange("requested_roles", e.target.value)}
              placeholder="เช่น Z_MM_BUYER, ME21N, MIGO"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>วันที่ต้องการเริ่มใช้งาน</label>
            <input
              type="date"
              value={String(formData.effective_date || "")}
              onChange={(e) => onChange("effective_date", e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>เหตุผลความจำเป็นทางธุรกิจ</label>
          <textarea
            rows={3}
            value={String(formData.justification || "")}
            onChange={(e) => onChange("justification", e.target.value)}
            placeholder="ระบุหน้าที่ความรับผิดชอบที่ต้องใช้สิทธิ์นี้"
            className={inputClass}
          />
        </div>
      </div>
    );
  }

  if (docCode === "PURCHASE_REQ") {
    const amountVal = Number(formData.total_amount || 0);
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-indigo-800">
          <DollarSign className="w-4 h-4" />
          <h3 className="text-sm font-bold">
            รายละเอียดใบขออนุมัติจัดซื้อ (Conditional Cross-Department)
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>ชื่อผู้ขาย (Vendor)</label>
            <input
              type="text"
              value={String(formData.vendor_name || "")}
              onChange={(e) => onChange("vendor_name", e.target.value)}
              placeholder="เช่น บริษัท ไอที โซลูชั่น จำกัด"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Cost Center</label>
            <input
              type="text"
              value={String(formData.cost_center || "")}
              onChange={(e) => onChange("cost_center", e.target.value)}
              placeholder="เช่น CC-OPS-1001"
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass}>
              มูลค่ารวม (บาท){" "}
              <span className="text-indigo-600 font-normal">
                — หากเกิน 50,000 บาท ระบบจะเพิ่มขั้นอนุมัติ MD อัตโนมัติ
              </span>
            </label>
            <input
              type="number"
              min={0}
              value={
                formData.total_amount === undefined || formData.total_amount === ""
                  ? ""
                  : Number(formData.total_amount)
              }
              onChange={(e) => onChange("total_amount", Number(e.target.value))}
              placeholder="เช่น 35000 หรือ 75000"
              className={inputClass}
            />
            {amountVal > 50000 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 mt-2">
                วงเงินเกิน 50,000 บาท ({amountVal.toLocaleString("th-TH")} บาท) — สายอนุมัติจะเพิ่มขั้นกรรมการผู้จัดการ (MD) โดยอัตโนมัติ
              </p>
            )}
          </div>
        </div>
        <div>
          <label className={labelClass}>รายการสินค้า / บริการ</label>
          <textarea
            rows={2}
            value={String(formData.item_summary || "")}
            onChange={(e) => onChange("item_summary", e.target.value)}
            placeholder="ระบุชื่อสินค้า จำนวน และสเปกเบื้องต้น"
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>เหตุผลความจำเป็น</label>
          <textarea
            rows={2}
            value={String(formData.justification || "")}
            onChange={(e) => onChange("justification", e.target.value)}
            placeholder="ระบุความจำเป็นในการจัดซื้อ"
            className={inputClass}
          />
        </div>
      </div>
    );
  }

  return null;
}
