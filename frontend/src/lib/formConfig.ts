export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".xlsx",
  ".xls",
  ".docx",
  ".doc",
  ".txt",
];
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export function getDefaultFormData(docCode?: string): Record<string, unknown> {
  if (docCode === "LEAVE_OT") {
    return { request_subtype: "Annual Leave" };
  }
  if (docCode === "SAP_AUTH") {
    return { sap_system: "S/4HANA PRD" };
  }
  return {};
}

export const FIELD_LABELS_TH: Record<string, string> = {
  request_subtype: "ประเภทย่อย",
  start_date: "วันที่เริ่มต้น",
  end_date: "วันที่สิ้นสุด",
  hours_or_days: "จำนวนวัน / ชั่วโมง",
  reason: "เหตุผล",
  sap_system: "ระบบ SAP",
  sap_user_id: "SAP User ID",
  requested_roles: "Role / T-Code ที่ขอใช้งาน",
  effective_date: "วันที่ต้องการเริ่มใช้งาน",
  justification: "เหตุผลความจำเป็นทางธุรกิจ",
  vendor_name: "ชื่อผู้ขาย (Vendor)",
  cost_center: "Cost Center",
  item_summary: "รายการสินค้า / บริการ",
  total_amount: "มูลค่ารวม (บาท)",
};

export function formatFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (key === "total_amount") {
    const num = Number(value);
    if (!Number.isNaN(num)) {
      return `${num.toLocaleString("th-TH")} บาท`;
    }
  }
  return String(value);
}

export function getDeptTheme(deptNameOrCode?: string | null): {
  bg: string;
  text: string;
  border: string;
  avatar: string;
} {
  const key = (deptNameOrCode || "").toUpperCase();
  if (key.includes("EXEC") || key.includes("EXECUTIVE")) {
    return {
      bg: "bg-indigo-50",
      text: "text-indigo-700",
      border: "border-indigo-200",
      avatar: "bg-indigo-600 text-white",
    };
  }
  if (key.includes("IT") || key.includes("INFORMATION")) {
    return {
      bg: "bg-blue-50",
      text: "text-blue-700",
      border: "border-blue-200",
      avatar: "bg-blue-600 text-white",
    };
  }
  if (key.includes("FIN") || key.includes("FINANCE")) {
    return {
      bg: "bg-emerald-50",
      text: "text-emerald-700",
      border: "border-emerald-200",
      avatar: "bg-emerald-600 text-white",
    };
  }
  if (key.includes("HR") || key.includes("HUMAN")) {
    return {
      bg: "bg-violet-50",
      text: "text-violet-700",
      border: "border-violet-200",
      avatar: "bg-violet-600 text-white",
    };
  }
  if (key.includes("OPS") || key.includes("OPERATION")) {
    return {
      bg: "bg-sky-50",
      text: "text-sky-700",
      border: "border-sky-200",
      avatar: "bg-sky-600 text-white",
    };
  }
  return {
    bg: "bg-slate-50",
    text: "text-slate-700",
    border: "border-slate-200",
    avatar: "bg-slate-600 text-white",
  };
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return fullName.slice(0, 2).toUpperCase();
}
