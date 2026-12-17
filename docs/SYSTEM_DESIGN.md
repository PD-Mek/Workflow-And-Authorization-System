# เอกสารออกแบบโครงสร้างระบบ (System Architecture & Design Document)
**ชื่อโปรเจค:** Enterprise Workflow & Authorization Web Application  
**สถานะเอกสาร:** v2.1 — Synced with Phase 1 Implementation & Refactor (`2026-12-17`)  
**Tech Stack ที่ใช้งานจริง:** Python 3.12 (FastAPI 0.115) + Next.js 15 (React 19, TypeScript, Standalone Build) + PostgreSQL 16 + Docker Compose + Mailpit

---

## 1. ภาพรวมและเป้าหมายของระบบ (System Overview & Goals)

ระบบ **Workflow & Authorization Web Application** มีเป้าหมายเพื่อยกระดับกระบวนการขออนุมัติเอกสารภายในองค์กรจากรูปแบบกระดาษ (Paper-based) ให้เป็นระบบดิจิทัลบนเว็บแอปพลิเคชันที่โปร่งใส ตรวจสอบย้อนหลังได้ และรองรับทั้งการอนุมัติ **ภายในแผนกเดียวกัน (Intra-Department)** และ **ข้ามแผนก (Cross-Department)**

### เป้าหมายหลัก (Core Objectives)
1. **Self-Service Portal:** พนักงานทุกคนสามารถเข้าสู่ระบบเพื่อสร้างคำร้อง ตรวจสอบรายละเอียด ติดตามสถานะแบบ Real-time และกดอนุมัติ/ปฏิเสธได้ตามสิทธิ์
2. **Dynamic & Configurable Workflow:** รองรับการกำหนดสายอนุมัติได้ทั้งแบบอ้างอิงตามโครงสร้างองค์กร (Org Chart) และแบบข้ามแผนกตามประเภทเอกสารหรือเงื่อนไข (เช่น วงเงิน)
3. **Full Transparency via Email Notifications:** แจ้งเตือนทางอีเมลในทุกการเปลี่ยนสถานะไปยังผู้ร้องขอ (Requester) และผู้เกี่ยวข้องทั้งหมดใน Workflow
4. **Decoupled Master Data (Mock-Ready):** เริ่มต้นใช้งานด้วยข้อมูลจำลอง (Mock Data) สำหรับ Organization Chart และ Employee Master โดยออกแบบโครงสร้างให้สามารถเชื่อมต่อกับระบบจริง (เช่น SAP HR, Active Directory, HRIS) ในอนาคตได้โดยไม่กระทบ Core Logic
5. **Auditability & Security:** บันทึกประวัติการกระทำทั้งหมด (Audit Trail) และควบคุมสิทธิ์การเข้าถึงข้อมูลอย่างเข้มงวด (Authorization)

---

## 2. สถาปัตยกรรมระบบภาพรวม (High-Level System Architecture)

ออกแบบเป็น **Modular Layered Architecture** เพื่อให้แยกส่วนรับผิดชอบชัดเจน เปลี่ยนแปลงหรือขยายฟีเจอร์ได้ง่าย ไม่ว่าจะเลือกพัฒนาด้วย Tech Stack ใดในภายหลัง

```mermaid
flowchart TD
    User["ผู้ใช้งาน (Requester / Approver / Admin)"] --> WebUI["Presentation Layer (Web Application UI)"]
    WebUI --> APILayer["API Layer & Auth Middleware (REST / GraphQL)"]

    subgraph CoreModules["Core Application Modules (Business Logic)"]
        IAM["1. Identity & Authorization (AuthN / RBAC / ABAC)"]
        OrgMod["2. Organization & Employee Module (Mock Data / Adapter)"]
        WFEngine["3. Workflow Engine (Template, Routing, Step Resolution)"]
        DocMod["4. Document & Request Module (Forms, State Machine, Files)"]
        NotifMod["5. Notification Service (Event Dispatcher & Email Templates)"]
        AuditMod["6. Audit Trail & Reporting Module"]
    end

    APILayer --> IAM
    APILayer --> OrgMod
    APILayer --> WFEngine
    APILayer --> DocMod
    APILayer --> AuditMod

    DocMod --> WFEngine
    WFEngine --> OrgMod
    DocMod --> NotifMod
    DocMod --> AuditMod

    subgraph Infrastructure["Data & Infrastructure Layer"]
        DB[("Relational Database")]
        FileStore[("Object / File Storage")]
        Queue["Background Job / Queue"]
        SMTP["Email Service (SMTP / Mock Mail Server)"]
    end

    CoreModules --> DB
    DocMod --> FileStore
    NotifMod --> Queue
    Queue --> SMTP
```

> **เหตุผลที่แยก Background Queue สำหรับอีเมล:** การส่งอีเมลไปยังผู้เกี่ยวข้องหลายคนพร้อมกันหากทำแบบ Synchronous จะทำให้ผู้ใช้งานต้องรอหน้าเว็บหมุนนาน และหาก SMTP มีปัญหาจะทำให้การกดอนุมัติล้มเหลว การใช้ Async Queue (หรือ Background Worker) จะช่วยให้การกดอนุมัติตอบสนองทันที และสามารถ Retry การส่งอีเมลอัตโนมัติได้

---

## 3. โครงสร้างโมดูลหลักและฟังก์ชันการทำงาน (Core Modules)

### 3.1 Identity & Authorization Module (การยืนยันตัวตนและสิทธิ์การใช้งาน)
ใช้โมเดลแบบผสมผสานระหว่าง **RBAC (Role-Based Access Control)** และ **Contextual/Org-Based Access Control** (คล้ายแนวคิด Authorization Object ใน SAP)

| บทบาท (Role) | สร้าง/ส่งคำร้อง | ดูคำร้องของตนเอง | ดูคำร้องในสายงาน/แผนก | อนุมัติ/ปฏิเสธ (เฉพาะขั้นที่ได้รับมอบหมาย) | จัดการ Org / User / Workflow | ดู Audit Log ทั้งระบบ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Employee (General User)** | ได้ | ได้ | เฉพาะที่เกี่ยวข้อง | ได้ (หากมีชื่อใน Step) | ไม่ได้ | เฉพาะคำร้องที่เกี่ยวข้อง |
| **Department Manager** | ได้ | ได้ | ได้ (ภายในแผนก) | ได้ | ไม่ได้ | เฉพาะภายในแผนก |
| **Workflow Admin** | ได้ | ได้ | ได้ (ตาม Scope) | ได้ (หากมีชื่อใน Step) | จัดการ Workflow & Form | ได้ |
| **System Admin** | ได้ | ได้ | ได้ทั้งหมด | ไม่ควรอนุมัติแทน (Separation of Duties) | จัดการทั้งหมด | ได้ทั้งหมด |

*หมายเหตุ:* การตรวจสอบสิทธิ์ต้องทำที่ **Backend ทุก Request** (ห้ามซ่อนแค่ปุ่มบน Frontend) โดยเฉพาะการกด Approve/Reject ต้องตรวจสอบว่า `current_user.employee_id == current_step.assigned_approver_id` และสถานะคำร้องยังเป็น `IN_REVIEW`

### 3.2 Organization & Employee Module (โครงสร้างองค์กรและพนักงาน)
ออกแบบให้รองรับลำดับชั้นองค์กรเพื่อใช้คำนวณสายอนุมัติอัตโนมัติ:
- **โครงสร้างลำดับชั้น:** `Company` → `Department` (รองรับ `parent_department_id` เพื่อทำโครงสร้างต้นไม้แบบไม่จำกัดชั้น) → `Employee`
- **ความสัมพันธ์หัวหน้า-ลูกน้อง:** เก็บ `manager_id` ที่ตัวพนักงาน และ `head_employee_id` ที่ระดับแผนก
- **Data Source Adapter Pattern:** ใน Phase แรกดึงข้อมูลจากตาราง Mock Data ในฐานข้อมูล (มี Seed Script สร้างข้อมูลจำลอง) และมีหน้าจอให้ Admin แก้ไข/จำลองโครงสร้างได้ เมื่อพร้อมขึ้น Production สามารถเปลี่ยนไป Sync จาก SAP/AD/HRIS ได้ทันที

### 3.3 Workflow Engine (ระบบจัดการสายการอนุมัติ)
หัวใจสำคัญของระบบคือการแยก **Workflow Template (แม่แบบ)** ออกจาก **Workflow Instance (สายอนุมัติจริงของเอกสารแต่ละใบ)**

1. **Workflow Template & Versioning:**
   - กำหนดสายอนุมัติแยกตามประเภทเอกสาร (`Document Type`)
   - รองรับเงื่อนไข (Conditional Rules) เช่น หาก `amount > 50,000` ให้เพิ่มขั้นอนุมัติระดับ Director
   - เมื่อมีการแก้ไข Template จะสร้างเป็น Version ใหม่ เพื่อไม่ให้กระทบเอกสารที่กำลังวิ่งอยู่
2. **Approver Resolution Types (วิธีหาตัวผู้อนุมัติอัตโนมัติ):**
   - `LINE_MANAGER`: ดึงหัวหน้างานโดยตรงของผู้ร้องขอจาก Org Chart
   - `REQUESTER_DEPT_HEAD`: ดึงหัวหน้าแผนกของผู้ร้องขอเอง (เหมาะสำหรับ **Intra-Department** หรือขั้นอนุมัติระดับแผนกต้นทางก่อนส่งข้ามแผนก)
   - `DEPARTMENT_HEAD`: ดึงหัวหน้าแผนกปลายทางที่กำหนดผ่าน `target_department_id` (เหมาะสำหรับ **Cross-Department** เช่น ขอสิทธิ์ SAP ต้องผ่านหัวหน้าแผนก IT หรือใบขอซื้อผ่านหัวหน้าแผนก Finance / Executive)
   - `SPECIFIC_ROLE`: ระบุตามบทบาท/กลุ่มงาน (`target_role_id`) โดยตรวจสอบทั้ง `Employee.is_active` และ `User.is_active`
   - `SPECIFIC_USER`: ระบุตัวบุคคลโดยตรง (`target_employee_id` เช่น SAP Specialist)
   - *Active Approver Check:* ทุกประเภทจะตรวจสอบว่า `Employee.is_active == True` เสมอ หากผู้อนุมัติในขั้นนั้นถูกปิดใช้งาน/ลาออก ระบบจะข้ามขั้นนั้นอัตโนมัติเพื่อไม่ให้ Workflow ค้าง
3. **Runtime Snapshot (การตรึงสายอนุมัติเมื่อกด Submit):**
   - ทันทีที่ผู้ร้องขอกด Submit ระบบจะคำนวณรายชื่อผู้อนุมัติทุกขั้นจาก Org Chart ณ เวลานั้น แล้วบันทึกเป็น `request_approval_steps`
   - ข้อดี: ทุกคนเห็นแผนผังสายอนุมัติล่วงหน้าได้ครบทุกขั้น และหากมีการย้ายแผนกกลางคัน เอกสารเดิมจะไม่พัง (พร้อมมีฟีเจอร์ให้ Admin Re-assign กรณีผู้อนุมัติลาออก/ลาพักร้อน)

### 3.4 Document & Request Lifecycle (วงจรชีวิตคำร้อง)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: สร้างคำร้อง (บันทึกฉบับร่าง)
    DRAFT --> SUBMITTED: กดส่งคำร้อง
    DRAFT --> CANCELLED: ยกเลิกฉบับร่าง

    SUBMITTED --> IN_REVIEW: ระบบสร้าง Approval Steps & แจ้งเตือน Step 1
    IN_REVIEW --> IN_REVIEW: ผู้อนุมัติขั้นปัจจุบันกด Approve (ยังมีขั้นถัดไป)
    IN_REVIEW --> APPROVED: ผู้อนุมัติขั้นสุดท้ายกด Approve
    IN_REVIEW --> REJECTED: ผู้อนุมัติกด Reject (บังคับระบุเหตุผล)
    IN_REVIEW --> RETURNED: ผู้อนุมัติส่งกลับเพื่อแก้ไข (บังคับระบุเหตุผล)
    IN_REVIEW --> CANCELLED: ผู้ร้องขอยกเลิกคำร้อง

    RETURNED --> SUBMITTED: ผู้ร้องขอแก้ไขและส่งใหม่ (เพิ่ม Revision)
    APPROVED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

- **กติกาการส่งกลับแก้ไข (Return for Revision):**
  - ผู้อนุมัติในขั้นปัจจุบันสามารถกด **Return** พร้อมระบุเหตุผลที่ต้องแก้ไข
  - สถานะคำร้องเปลี่ยนเป็น `RETURNED` ผู้ร้องขอสามารถแก้ไขข้อมูลฟอร์มหรือไฟล์แนบแล้วกด **Submit** ใหม่ได้
  - เมื่อส่งใหม่ ระบบจะเพิ่มเลข `revision_no` และเริ่มรอบการอนุมัติใหม่จาก Step 1 โดยเก็บประวัติของ Revision ก่อนหน้าไว้ครบถ้วนใน `request_approval_steps` และ `request_audit_logs`
- **โครงสร้างข้อมูลเอกสาร (Hybrid Schema — รองรับทั้ง Phase 1 และ Phase 2):**
  - **Phase 1:** พัฒนาเป็นฟอร์มมาตรฐาน 3 ประเภทเอกสารหลัก (Fixed UI Forms) ที่จัดเก็บรายละเอียดเฉพาะไว้ในคอลัมน์ `form_data` (JSON)
  - **Phase 2:** ต่อยอดเป็น **Dynamic Form Builder** โดยใช้ตาราง `document_types.form_schema` และ `requests.form_data` เดิมได้ทันทีโดยไม่ต้องรื้อฐานข้อมูล
  - **Standard Fields (ฟิลด์กลางทุกเอกสารมีเหมือนกัน):** เลขที่เอกสาร (`REQ-YYYYMM-XXXX`), ประเภทเอกสาร, หัวข้อ, ผู้ร้องขอ, แผนก, ความเร่งด่วน, สถานะ, `revision_no`, วันที่สร้าง/อัปเดต
  - **Attachments:** รองรับการแนบไฟล์ประกอบการพิจารณา (PDF, รูปภาพ, Excel)

### 3.5 Notification Engine (ระบบแจ้งเตือนผ่านอีเมล)
ทำงานแบบ Event-Driven ทุกครั้งที่สถานะเปลี่ยน โดยจำกัดขอบเขตผู้รับเฉพาะ **ผู้ร้องขอ (Requester) + ผู้อนุมัติที่ผ่านมือแล้ว (Previous Approvers) + ผู้อนุมัติขั้นถัดไป (Current/Next Approver)** เพื่อไม่ให้ส่งอีเมลรบกวนผู้อนุมัติขั้นถัดไปที่ยังไม่ถึงคิว

| เหตุการณ์ (Event) | ผู้ร้องขอ (Requester) | ผู้อนุมัติขั้นปัจจุบัน/ถัดไป (Current Approver) | ผู้อนุมัติที่ผ่านมือแล้ว (Previous Approvers) |
| :--- | :---: | :---: | :---: |
| **Submitted / Resubmitted** (ส่งคำร้องใหม่/ส่งหลังแก้ไข) | แจ้งยืนยันการส่ง | แจ้งเตือน Step 1 ให้เข้ามาอนุมัติ (**Action Required**) | *(ยังไม่มี / หาก Resubmit แจ้งผู้เคยตีกลับเพื่อทราบ)* |
| **Step Approved** (อนุมัติขั้นย่อย) | แจ้งความคืบหน้า | แจ้งเตือนขั้นถัดไป (**Action Required**) | แจ้งความคืบหน้า (FYI) |
| **Fully Approved** (อนุมัติครบทุกขั้น) | แจ้งผลการอนุมัติสมบูรณ์ | - | แจ้งปิดงาน (Completed) |
| **Rejected** (ถูกปฏิเสธ) | แจ้งผลพร้อมเหตุผล | - | แจ้งยุติ Workflow พร้อมเหตุผล |
| **Returned** (ส่งกลับแก้ไข) | แจ้งให้แก้ไขพร้อมเหตุผล (**Action Required**) | - | แจ้งสถานะส่งกลับแก้ไข |
| **Cancelled** (ผู้ขอยกเลิก) | แจ้งยืนยันการยกเลิก | แจ้งยกเลิกงานรออนุมัติ | แจ้งยุติ Workflow |

- **Email Content:** ระบุเลขที่เอกสาร, หัวข้อ, ผู้ร้องขอ, สถานะปัจจุบัน, ความคิดเห็นล่าสุด และปุ่ม **Deep Link** กดเปิดหน้ารายละเอียดเอกสารได้ทันที
- **Notification Log & Manual Retry:** บันทึกทุกฉบับที่ส่ง (ผู้รับ, บทบาทผู้รับ, หัวข้อ, สถานะ `PENDING`/`SENT`/`FAILED`, `error_message`, `retry_count`, เวลาที่ส่ง) พร้อมรองรับการกด **Resend รายรายการ** และ **Retry Failed ทั้งหมด** ผ่าน API และหน้า UI `/notifications`

### 3.6 Audit Trail Module (ประวัติการตรวจสอบ)
บันทึกทุก Action แบบ Append-only (ห้ามแก้ไขหรือลบ):
- `actor_id` (ใครเป็นคนทำ)
- `action` (`CREATED`, `UPDATED`, `SUBMITTED`, `RESUBMITTED`, `APPROVED`, `REJECTED`, `RETURNED`, `CANCELLED`)
- `from_status` → `to_status`
- `comment` (เหตุผล/หมายเหตุ)
- `created_at` (วันเวลาที่ดำเนินการแบบ UTC Timestamp)

---

## 4. โครงสร้างฐานข้อมูลระดับ Logical (Entity Relationship Diagram)

ออกแบบสำหรับ **Relational Database (SQL)** เพื่อความถูกต้องของข้อมูล (ACID Transaction) โดยเฉพาะตอนเปลี่ยนสถานะการอนุมัติ

```mermaid
erDiagram
    DEPARTMENTS ||--o{ DEPARTMENTS : "parent_department"
    DEPARTMENTS ||--o{ EMPLOYEES : "belongs_to"
    EMPLOYEES ||--o{ EMPLOYEES : "manager_of"
    EMPLOYEES ||--o| USERS : "has_account"
    USERS ||--o{ USER_ROLES : "assigned"
    ROLES ||--o{ USER_ROLES : "granted"

    DOCUMENT_TYPES ||--o{ WORKFLOW_TEMPLATES : "has_versions"
    WORKFLOW_TEMPLATES ||--o{ WORKFLOW_TEMPLATE_STEPS : "defines"

    DOCUMENT_TYPES ||--o{ REQUESTS : "categorizes"
    EMPLOYEES ||--o{ REQUESTS : "submits"
    WORKFLOW_TEMPLATES ||--o{ REQUESTS : "uses_snapshot_of"

    REQUESTS ||--o{ REQUEST_APPROVAL_STEPS : "tracks_steps"
    EMPLOYEES ||--o{ REQUEST_APPROVAL_STEPS : "assigned_approver"
    REQUESTS ||--o{ REQUEST_ATTACHMENTS : "has_files"
    REQUESTS ||--o{ REQUEST_AUDIT_LOGS : "records_history"
    REQUESTS ||--o{ NOTIFICATION_LOGS : "triggers_emails"

    DEPARTMENTS {
        uuid id PK
        string code UK
        string name
        uuid parent_department_id FK
        uuid head_employee_id FK
    }

    EMPLOYEES {
        uuid id PK
        string emp_code UK
        string full_name
        string email UK
        string position_title
        uuid department_id FK
        uuid manager_id FK
        boolean is_active
    }

    USERS {
        uuid id PK
        uuid employee_id FK
        string username UK
        string password_hash
        boolean is_active
    }

    ROLES {
        uuid id PK
        string code UK
        string name
    }

    USER_ROLES {
        uuid id PK
        uuid user_id FK
        uuid role_id FK
    }

    DOCUMENT_TYPES {
        uuid id PK
        string code UK
        string name
        text description
        jsonb form_schema
        boolean is_active
    }

    WORKFLOW_TEMPLATES {
        uuid id PK
        uuid document_type_id FK
        int version
        string name
        boolean is_active
    }

    WORKFLOW_TEMPLATE_STEPS {
        uuid id PK
        uuid template_id FK
        int step_order
        string step_name
        string approver_type
        uuid target_department_id FK
        uuid target_role_id FK
        uuid target_employee_id FK
        json condition_rule
    }

    REQUESTS {
        uuid id PK
        string request_no UK
        uuid document_type_id FK
        uuid workflow_template_id FK
        uuid requester_id FK
        string title
        string priority
        jsonb form_data
        string status
        int revision_no
        int current_step_order
        int version_lock
        timestamp created_at
        timestamp updated_at
    }

    REQUEST_APPROVAL_STEPS {
        uuid id PK
        uuid request_id FK
        int revision_no
        int step_order
        string step_name
        uuid assigned_approver_id FK
        string status
        text comment
        timestamp acted_at
    }

    REQUEST_ATTACHMENTS {
        uuid id PK
        uuid request_id FK
        string file_name
        string mime_type
        string storage_path
        uuid uploaded_by FK
        timestamp uploaded_at
    }

    REQUEST_AUDIT_LOGS {
        uuid id PK
        uuid request_id FK
        uuid actor_id FK
        string action
        string from_status
        string to_status
        text comment
        timestamp created_at
    }

    NOTIFICATION_LOGS {
        uuid id PK
        uuid request_id FK
        string event_type
        string recipient_email
        string recipient_role
        string subject
        string status
        text error_message
        int retry_count
        timestamp sent_at
    }
```

> ฟิลด์ `version_lock` ในตาราง `REQUESTS` มีไว้สำหรับ **Optimistic Locking** เพื่อป้องกันปัญหา Race Condition (เช่น กรณีมีการกดปุ่ม Approve/Reject ซ้ำพร้อมกัน 2 ครั้ง หรือผู้ขอกด Cancel พร้อมกับที่ผู้อนุมัติกด Approve)

---

## 5. ลำดับการทำงานแบบ End-to-End (Cross-Department Workflow Sequence)

ตัวอย่างเหตุการณ์: พนักงานแผนก Operations ส่งคำร้อง **ขอสิทธิ์เข้าใช้งาน SAP (Cross-Department)** ซึ่งต้องผ่าน **หัวหน้าแผนกตนเอง (Step 1)** และ **หัวหน้าแผนก IT (Step 2)**

```mermaid
sequenceDiagram
    actor Req as Requester (Operations)
    participant App as Web App & Backend API
    participant WF as Workflow Engine & Org Chart
    participant DB as Database
    participant Mail as Email Queue / SMTP
    actor Mgr1 as Approver 1 (Ops Manager)
    actor Mgr2 as Approver 2 (IT Manager)

    Req->>App: 1. สร้างและกด Submit คำร้อง
    App->>WF: 2. Resolve สายอนุมัติจาก Template + Org Chart
    WF-->>App: ได้ Step 1 (Ops Mgr), Step 2 (IT Mgr)
    App->>DB: 3. บันทึก Request, Approval Steps และ Audit Log
    App->>Mail: 4. ส่ง Event "SUBMITTED"
    Mail-->>Req: อีเมลยืนยันการส่งคำร้อง
    Mail-->>Mgr1: อีเมลแจ้งเตือนรออนุมัติ (Action Required)
    Note over Mgr2: ยังไม่ส่งอีเมลถึง Mgr2 จนกว่าจะผ่าน Step 1

    Mgr1->>App: 5. ตรวจสอบรายละเอียดและกด Approve
    App->>DB: 6. อัปเดต Step 1 = APPROVED, ขยับไป Step 2, บันทึก Audit Log
    App->>Mail: 7. ส่ง Event "STEP_APPROVED"
    Mail-->>Req: อีเมลแจ้งความคืบหน้า (ผ่าน Step 1 แล้ว)
    Mail-->>Mgr2: อีเมลแจ้งเตือนรออนุมัติ (Action Required)

    Mgr2->>App: 8. ตรวจสอบรายละเอียดและกด Approve (ขั้นสุดท้าย)
    App->>DB: 9. อัปเดต Step 2 = APPROVED, Request = APPROVED, บันทึก Audit Log
    App->>Mail: 10. ส่ง Event "FULLY_APPROVED"
    Mail-->>Req: อีเมลแจ้งอนุมัติสมบูรณ์
    Mail-->>Mgr1: อีเมลแจ้งปิดงาน (Previous Approver)
    Mail-->>Mgr2: อีเมลแจ้งปิดงาน
```

---

## 6. โครงสร้าง REST API จริงในระบบ (Implemented REST API — Phase 1)

แบ่งกลุ่มตาม Domain (ตรวจสอบเอกสาร Interactive OpenAPI ได้ที่ `/docs` เมื่อรัน Backend):

| กลุ่ม (Group) | Endpoint | หน้าที่ |
| :--- | :--- | :--- |
| **Health** | `GET /health` | ตรวจสอบสถานะการทำงานของ Backend Service |
| **Auth** | `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/auth/demo-users` | เข้าสู่ระบบด้วย Stateless JWT, ดึงข้อมูลผู้ใช้และสิทธิ์, ดึงรายชื่อบัญชีทดสอบสำหรับ Quick Switch User |
| **Org & Employees** | `GET /api/org-chart`, `GET /api/employees` | แสดงผังองค์กรแบบ Tree และรายชื่อพนักงาน (จาก Mock Data) |
| **Document Types** | `GET /api/document-types` | ดึงประเภทเอกสารและโครงสร้างฟอร์มที่เปิดใช้งาน |
| **Dashboard** | `GET /api/dashboard/summary` | สรุปตัวเลข KPI ด้วย SQL Aggregation (`GROUP BY` / `COUNT(DISTINCT)`) โดยไม่โหลดข้อมูลทั้งหมดเข้าหน่วยความจำ |
| **Workflow Preview** | `POST /api/requests/preview-workflow` | จำลองสายอนุมัติให้ผู้ใช้เห็นก่อนกด Submit จริง |
| **Requests & Approvals** | `GET /api/requests` (`?scope=&status=&limit=&offset=`), `POST /api/requests`, `GET /api/requests/{request_id}`, `PUT /api/requests/{request_id}`, `POST /api/requests/{request_id}/submit`, `POST /api/requests/{request_id}/approve`, `POST /api/requests/{request_id}/reject`, `POST /api/requests/{request_id}/return`, `POST /api/requests/{request_id}/cancel` | สร้าง, แก้ไข (Draft/Returned), ดูรายการพร้อม SQL-level RBAC filtering & Pagination, ดูรายละเอียดพร้อม Approval Steps และ Audit Trail, ส่งอนุมัติ, อนุมัติ, ปฏิเสธ, ส่งกลับแก้ไข และยกเลิก |
| **Attachments** | `POST /api/requests/{request_id}/attachments`, `GET /api/attachments/{attachment_id}` | อัปโหลดแบบ Chunked Streaming (64 KB/chunk, ≤ 10 MB, ตรวจ Allowlist) และดาวน์โหลดไฟล์แนบพร้อมตรวจสอบสิทธิ์ |
| **Admin & Logs** | `GET /api/admin/notification-logs`, `POST /api/admin/notification-logs/{log_id}/resend`, `POST /api/admin/notification-logs/retry-failed` | ดูประวัติการส่งอีเมล, ส่งซ้ำรายรายการ และส่งซ้ำทุกรายการที่ล้มเหลว (`FAILED`) (เฉพาะ Admin / Manager) |

---

## 7. โครงสร้างหน้าจอผู้ใช้งาน (Implemented UI Sitemap — Phase 1)

Frontend พัฒนาด้วย Next.js App Router พร้อม `AppProvider` (`AppContext`) สำหรับจัดการ Session/Summary State ร่วมกันทั้งแอป ลดการเรียก API ซ้ำเมื่อเปลี่ยนหน้า ประกอบด้วย 6 หน้าหลัก:

1. **Login Page (`/login`):** หน้าเข้าสู่ระบบพร้อมปุ่ม *Quick Switch User* สำหรับสลับบทบาททดสอบ Flow ระหว่าง Staff → Manager → Cross-Dept Approver ได้ทันที
2. **Dashboard & Request Workspace (`/`):** รวม KPI Cards สรุปสถานะงาน พร้อมแท็บสลับดู **Approval Inbox (งานรออนุมัติ)**, **My Requests (คำร้องของฉัน)** และรายการคำร้องในแผนกในหน้าเดียว
3. **Create Request (`/requests/new`):** เลือกประเภทเอกสาร (Leave/OT, SAP Auth, Purchase Requisition) → กรอกฟอร์มพร้อมค่าเริ่มต้น → แนบไฟล์ (ตรวจขนาด/นามสกุลฝั่ง Client) → **แสดง Preview สายอนุมัติอัตโนมัติ** (รองรับ `AbortSignal`) → Save Draft หรือ Submit
4. **Request Detail Page (`/requests/[id]`):**
   - ข้อมูลคำร้อง, ฟอร์มรายละเอียด และไฟล์แนบ (อัปโหลดเพิ่มและดาวน์โหลดผ่าน JWT Blob Download; รองรับแก้ไขฟอร์มและส่งใหม่เมื่อสถานะเป็น `DRAFT` หรือ `RETURNED`)
   - **Visual Workflow Stepper** (แสดงแต่ละขั้นชัดเจนว่าใครอนุมัติแล้ว กำลังค้างอยู่ที่ใคร และใครคือคนถัดไป)
   - ปุ่ม Action (`Approve` / `Reject` / `Return` / `Cancel` พร้อม `ConfirmModal` ยืนยันการยกเลิก) และช่องกรอก Comment (แสดงเฉพาะผู้ที่มีสิทธิ์)
   - **Audit Trail Timeline** แสดงประวัติการดำเนินการทุกขั้นตอน
5. **Organization Chart Viewer (`/org-chart`):** แสดงแผนผังองค์กรจำลองแบบ Tree View เพื่อดูโครงสร้างแผนก หัวหน้าแผนก และสายบังคับบัญชา
6. **Email Notification Logs (`/notifications`):** แสดงรายการอีเมลที่ระบบส่งออก (ผู้รับ, บทบาท, เหตุการณ์, สถานะ `SENT`/`FAILED`, จำนวนครั้งที่ส่งซ้ำ `retry_count`) พร้อมปุ่ม **ส่งซ้ำรายรายการ** และ **ส่งซ้ำที่ล้มเหลวทั้งหมด**

*(หมายเหตุ: หน้า Admin Settings สำหรับแก้ไข Org Chart และ Workflow Template ผ่าน UI อยู่ในแผน Phase 2)*

---

## 8. แนวทางออกแบบชุดข้อมูลจำลอง (Mock Data Blueprint)

เพื่อให้ทดสอบได้ครบทั้ง **ในแผนกเดียวกัน** และ **ข้ามแผนก** แนะนำให้จำลองโครงสร้างองค์กรขนาดกลาง (~12–15 คน) ดังนี้:

```text
Company: Demo Enterprise Co., Ltd.
├── Executive (MD: คุณสมชาย)
├── Operations Dept (Head: คุณวิชัย)
│   ├── Ops Supervisor (คุณสุดา)
│   └── Ops Staff (คุณกานต์, คุณพลอย)
├── IT Dept (Head: คุณธนา)
│   ├── SAP Specialist (คุณปณิธาน)
│   └── IT Support (คุณนนท์)
├── Finance & Accounting Dept (Head: คุณมาลี)
│   └── Finance Officer (คุณอ้อม)
└── HR Dept (Head: คุณพิมพ์)
    └── HR Officer (คุณต้น)
```

### ตัวอย่าง Use Cases ที่ควรจำลองไว้ทดสอบ (3 รูปแบบหลัก)
1. **Intra-Department (ภายในแผนกเดียว):** *คำร้องขอลาหยุด / ขอทำงานล่วงเวลา (OT)*
   - สายอนุมัติ: `Line Manager` → `Department Head`
2. **Cross-Department (ข้ามแผนก):** *คำร้องขอสิทธิ์เข้าใช้งานระบบ SAP (SAP Authorization Request)*
   - สายอนุมัติ: `Line Manager (แผนกผู้ขอ)` → `Department Head (แผนกผู้ขอ)` → `IT Department Head` → `SAP Specialist (ผู้ดำเนินการ)`
3. **Conditional Cross-Department (ข้ามแผนกตามเงื่อนไขวงเงิน):** *ใบขออนุมัติจัดซื้อ (Purchase Requisition)*
   - วงเงิน ≤ 50,000 บาท: `Line Manager` → `Finance Head`
   - วงเงิน > 50,000 บาท: `Line Manager` → `Finance Head` → `MD (Executive)`

---

## 9. ข้อกำหนดด้านความปลอดภัยและคุณภาพระบบ (Non-Functional Requirements)

- **Authorization & Query Performance:** ตรวจสอบสิทธิ์การดูและอนุมัติเอกสารทุกครั้งที่ Backend API โดย Push เงื่อนไขสิทธิ์ (`WHERE` / `EXISTS`), Pagination และ Dashboard Aggregation ลงไปที่ระดับ SQL Query เพื่อรองรับข้อมูลปริมาณมาก
- **Data Integrity & Concurrency:** ใช้ Database Transaction ทุกครั้งที่เปลี่ยนสถานะคำร้อง + Optimistic Locking ป้องกันการอนุมัติซ้อน
- **File Security & Streaming Upload:** ตรวจสอบชนิดไฟล์ (Allowlist เช่น `.pdf`, `.png`, `.jpg`, `.xlsx`, `.docx`, `.txt`), อัปโหลดแบบ Chunked Streaming (64 KB/chunk) จำกัดขนาด ≤ 10 MB และห้ามไฟล์ว่าง (0 bytes) พร้อมลบไฟล์ทิ้งทันทีหากอัปโหลดไม่สำเร็จ
- **Container Optimization:** Frontend ใช้ Next.js `output: "standalone"` ร่วมกับ Multi-stage Docker Build (`deps` → `builder` → `runner`) เพื่อลดขนาด Production Image
- **Email Testing in Development:** ช่วงพัฒนาแนะนำให้ใช้ Local Mock SMTP Server (เช่น **Mailpit** หรือ **MailHog**) เพื่อให้เห็นหน้าตาอีเมลที่ส่งออกจริงทุกฉบับโดยไม่ส่งไปรบกวนอีเมลจริง และสลับไปใช้ SMTP องค์กร (เช่น Microsoft 365 / SendGrid / AWS SES) ผ่าน Environment Variable ได้ทันทีเมื่อขึ้นใช้งานจริง

---

## 10. แผนการพัฒนาแบบแบ่งเฟสและ Tech Stack ที่ใช้งานจริง (Roadmap & Project Structure)

### ขอบเขตการพัฒนาและสถานะปัจจุบัน (Phased Roadmap)

| หัวข้อ | Phase 1: MVP — Released (`2026-12-16`) | Phase 2: Enterprise Expansion — Planned (`TBD`) |
| :--- | :--- | :--- |
| **Approval Actions** | `Approve`, `Reject`, **`Return for Revision` (ส่งกลับแก้ไขแล้วส่งใหม่)**, `Cancel` | เพิ่ม Re-assign โดย Admin, Auto-escalation (แจ้งเตือนเมื่อค้างนาน) |
| **Email Notification Scope** | ส่งเฉพาะ **ผู้ขอ + ผู้อนุมัติที่ผ่านมือแล้ว + ผู้อนุมัติขั้นถัดไป** | เพิ่มการตั้งค่า Notification Preferences / Digest Email |
| **Form Design** | **ฟอร์มมาตรฐาน 3 ประเภท** (Leave/OT ในแผนก, ขอสิทธิ์ SAP ข้ามแผนก, ใบขอซื้อตามวงเงิน) | **Dynamic Form Builder** (Admin สร้างและแก้ไขฟอร์มเองได้ผ่าน UI) |
| **Workflow Capabilities** | Sequential Approval, Intra/Cross-Department, Conditional Routing (เช่น วงเงิน) | **Parallel Approval** (อนุมัติพร้อมกันหลายคนในขั้นเดียว), **Delegation / Substitute** (มอบสิทธิ์อนุมัติแทนช่วงลา) |
| **Master Data & Admin UI** | Mock Data (Org Chart + Employee Master) พร้อม Seed Script และหน้า Org Chart Viewer | หน้า Admin Settings จัดการ Org/Workflow ผ่าน UI และเชื่อมต่อระบบจริง (SAP HR / Active Directory / SSO) |

### Tech Stack ที่ใช้งานจริง (Implemented Stack)

| เลเยอร์ (Layer) | เทคโนโลยีที่ใช้งาน | หน้าที่หลัก |
| :--- | :--- | :--- |
| **Frontend** | **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS + Lucide React** | Web UI, Dashboard, 3 Standard Forms, Visual Workflow Stepper, Org Chart Viewer, Notification Logs |
| **Backend API** | **Python 3.12 + FastAPI 0.115 + Pydantic v2 + PyJWT** | REST API, OpenAPI/Swagger Docs (`/docs`), Stateless JWT Auth, RBAC, Workflow Engine |
| **ORM & Migration** | **SQLAlchemy 2.0 + Alembic + psycopg 3** | Database Models, ACID Transactions, Optimistic Locking, Schema Migrations |
| **Database** | **PostgreSQL 16** | Relational Data + `JSONB` สำหรับ `form_data` และ `form_schema` |
| **Email & Dev SMTP** | **FastAPI BackgroundTasks + SMTP (`Mailpit` สำหรับ Dev)** | ส่งอีเมลแจ้งเตือนแบบ Async พร้อมบันทึก `notification_logs` และดูอีเมลจำลองที่ `localhost:8025` |
| **Infrastructure & Testing** | **Docker & Docker Compose + Pytest + HTTPX** | รันทั้งระบบ (`postgres`, `mailpit`, `backend`, `frontend`) ด้วยคำสั่งเดียว พร้อม Unit Tests สำหรับ Workflow Logic |

### โครงสร้าง Monorepo โปรเจค
```text
Workflow-And-Authorization-System/
├── docs/
│   ├── SYSTEM_DESIGN.md       # เอกสารออกแบบระบบฉบับนี้
│   └── screenshots/phase-1/   # ภาพตัวอย่างหน้าจอระบบ Phase 1
├── backend/                   # FastAPI + SQLAlchemy + Alembic + Seed Mock Data + Pytest (pytest.ini) + Dockerfile
├── frontend/                  # Next.js 15 (Standalone) + TypeScript + Tailwind CSS + AppContext + ConfirmModal + Dockerfile
├── docker-compose.yml         # รัน postgres, mailpit, backend, frontend
├── .env.example               # ตัวอย่าง Environment Variables
├── .gitignore
└── README.md                  # ภาพรวมโปรเจค, คู่มือการรันด้วย Docker และบัญชีทดสอบ
```
