import type {
  AttachmentOut,
  DashboardSummaryOut,
  DemoUserItem,
  DepartmentNode,
  DocumentTypeOut,
  NotificationLogOut,
  RequestDetailOut,
  RequestSummaryOut,
  TokenResponse,
  UserProfile,
  WorkflowPreviewResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "wf_access_token";
const USER_KEY = "wf_user_profile";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function setSession(token: string, user: UserProfile): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (!(init.body instanceof FormData)) {
    headers["Content-Type"] = headers["Content-Type"] || "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (res.status === 401 && typeof window !== "undefined" && !path.includes("/auth/login")) {
    clearSession();
    window.location.href = "/login";
    throw new Error("Session expired");
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errData = await res.json();
      detail = errData.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

export const api = {
  login: (username: string, password: string) =>
    apiFetch<TokenResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  me: () => apiFetch<UserProfile>("/api/auth/me"),
  demoUsers: () => apiFetch<DemoUserItem[]>("/api/auth/demo-users"),

  dashboardSummary: () => apiFetch<DashboardSummaryOut>("/api/dashboard/summary"),
  orgChart: () => apiFetch<DepartmentNode[]>("/api/org-chart"),
  documentTypes: () => apiFetch<DocumentTypeOut[]>("/api/document-types"),

  previewWorkflow: (
    document_type_id: string,
    form_data: Record<string, unknown>,
    signal?: AbortSignal
  ) =>
    apiFetch<WorkflowPreviewResponse>("/api/requests/preview-workflow", {
      method: "POST",
      body: JSON.stringify({ document_type_id, form_data }),
      signal,
    }),

  listRequests: (scope: "all" | "mine" | "pending_approval" = "all") =>
    apiFetch<RequestSummaryOut[]>(`/api/requests?scope=${scope}`),

  getRequest: (id: string) => apiFetch<RequestDetailOut>(`/api/requests/${id}`),

  createRequest: (payload: {
    document_type_id: string;
    title: string;
    priority: string;
    form_data: Record<string, unknown>;
    submit_immediately: boolean;
  }) =>
    apiFetch<RequestDetailOut>("/api/requests", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateRequest: (
    id: string,
    payload: { title: string; priority: string; form_data: Record<string, unknown> }
  ) =>
    apiFetch<RequestDetailOut>(`/api/requests/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  submitRequest: (id: string) =>
    apiFetch<RequestDetailOut>(`/api/requests/${id}/submit`, { method: "POST" }),

  approveRequest: (id: string, comment: string, version_lock: number) =>
    apiFetch<RequestDetailOut>(`/api/requests/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ comment: comment || null, version_lock }),
    }),

  rejectRequest: (id: string, comment: string, version_lock: number) =>
    apiFetch<RequestDetailOut>(`/api/requests/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ comment, version_lock }),
    }),

  returnRequest: (id: string, comment: string, version_lock: number) =>
    apiFetch<RequestDetailOut>(`/api/requests/${id}/return`, {
      method: "POST",
      body: JSON.stringify({ comment, version_lock }),
    }),

  cancelRequest: (id: string, comment: string) =>
    apiFetch<RequestDetailOut>(`/api/requests/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ comment: comment || null }),
    }),

  uploadAttachment: (requestId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return apiFetch<AttachmentOut>(`/api/requests/${requestId}/attachments`, {
      method: "POST",
      body: formData,
    });
  },

  downloadAttachment: async (attachmentId: string, fileName: string): Promise<void> => {
    const token = getStoredToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const res = await fetch(`${API_BASE}/api/attachments/${attachmentId}`, {
      headers,
      cache: "no-store",
    });
    if (res.status === 401 && typeof window !== "undefined") {
      clearSession();
      window.location.href = "/login";
      throw new Error("Session expired");
    }
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errData = await res.json();
        detail = errData.detail || detail;
      } catch {
        // ignore
      }
      throw new Error(detail);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  notificationLogs: () => apiFetch<NotificationLogOut[]>("/api/admin/notification-logs"),

  resendNotificationLog: (logId: string) =>
    apiFetch<NotificationLogOut>(`/api/admin/notification-logs/${logId}/resend`, {
      method: "POST",
    }),

  retryFailedNotifications: () =>
    apiFetch<NotificationLogOut[]>("/api/admin/notification-logs/retry-failed", {
      method: "POST",
    }),
};
