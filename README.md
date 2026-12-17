# Enterprise Workflow & Authorization System

> ระบบเว็บแอปพลิเคชันจำลองการบริหารจัดการคำร้องและสายการอนุมัติเอกสารภายในองค์กร รองรับทั้งการอนุมัติภายในแผนก (Intra-Department) และข้ามแผนก (Cross-Department) พร้อมระบบควบคุมสิทธิ์ตามบทบาทและโครงสร้างองค์กร, การส่งกลับแก้ไข, ประวัติการตรวจสอบ และระบบแจ้งเตือนสถานะผ่านอีเมล

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![Gemini](https://img.shields.io/badge/AI-Gemini-4285F4?logo=googlegemini&logoColor=white)](https://gemini.google.com/)
[![Antigravity](https://img.shields.io/badge/Built%20with-Antigravity-6366F1?logo=google&logoColor=white)](https://antigravity.google/)

---

## 1. ที่มาของโปรเจค (Project Background)

การขออนุมัติงานภายในองค์กรด้วยเอกสารกระดาษ (เช่น ใบลา, ขอสิทธิ์ระบบ หรือใบขอซื้อ) มักทำให้เกิดปัญหาในทางปฏิบัติหลายอย่าง:

- **ติดตามสถานะไม่ได้:** ไม่รู้ว่าเอกสารกำลังค้างอยู่ที่ใคร หรือต้องรออีกนานแค่ไหน
- **ล่าช้าและตกหล่นง่าย:** เอกสารที่ต้องเซ็นหลายขั้นตอนหรือข้ามแผนกมักเดินเรื่องช้า ส่งผิดคน หรืออาจสูญหายระหว่างทาง
- **แก้ไขซ้ำซ้อน:** เมื่อเอกสารมีข้อมูลผิดต้องพิมพ์ใหม่และเริ่มเดินเซ็นใหม่ทั้งหมด
- **ตรวจสอบย้อนหลังยาก:** ไม่มีประวัติบันทึกชัดเจนว่าใครอนุมัติหรือปฏิเสธเมื่อไร และเพราะเหตุใด

โปรเจคนี้จึงถูกสร้างขึ้นเพื่อเปลี่ยนขั้นตอนการขออนุมัติจากกระดาษให้เป็นระบบออนไลน์ที่ชัดเจนและตรวจสอบย้อนหลังได้ทุกขั้นตอน

---

## 2. แนวทางการแก้ไขปัญหาและจุดเด่นของระบบ (Solution & Key Features)

ระบบถูกออกแบบด้วย **Modular Layered Architecture** เพื่อแยกส่วน Business Logic, Workflow Engine, Authorization และ Notification ออกจากกันอย่างชัดเจน:

- **Dynamic Workflow Engine & Runtime Snapshot**
  - แยก **Workflow Template** ออกจาก **Workflow Instance** รองรับการคำนวณผู้อนุมัติอัตโนมัติจากผังองค์กร (`LINE_MANAGER`, `REQUESTER_DEPT_HEAD`, `DEPARTMENT_HEAD`, `SPECIFIC_ROLE`, `SPECIFIC_USER`) พร้อมข้ามผู้อนุมัติที่สถานะไม่ Active อัตโนมัติ
  - รองรับเงื่อนไขแบบ **Conditional Routing** (เช่น ใบขอซื้อที่วงเงินเกิน 50,000 บาท จะเพิ่มขั้นอนุมัติระดับ Managing Director อัตโนมัติ)
  - มีระบบ **Workflow Preview** (รองรับ `AbortSignal` ป้องกัน Race Condition) ให้ผู้ร้องขอเห็นสายอนุมัติทั้งหมดก่อนกดส่ง และตรึงสายอนุมัติ (Snapshot) ณ เวลาที่กด Submit เพื่อไม่ให้เอกสารที่กำลังวิ่งอยู่ได้รับผลกระทบหากโครงสร้างองค์กรเปลี่ยนแปลงภายหลัง
- **Hybrid Authorization (RBAC + Org-Based Access Control) & Performance**
  - ตรวจสอบสิทธิ์ทุก Request ที่ฝั่ง Backend API โดย Push เงื่อนไขสิทธิ์, การกรองสถานะ และ Pagination (`limit`/`offset`) ลงไปที่ระดับ SQL Query โดยตรง
  - บังคับใช้ **Optimistic Locking (`version_lock`)** ร่วมกับ Database Transaction เพื่อป้องกันปัญหา Race Condition (เช่น การกด Approve ซ้ำพร้อมกัน หรือการ Cancel พร้อมกับการ Approve)
  - รองรับการอัปโหลดไฟล์แนบแบบ Chunked Streaming (จำกัดขนาดไม่เกิน 10 MB, ตรวจสอบ Allowlist) และดาวน์โหลดผ่าน JWT Authentication
- **Return for Revision & Append-only Audit Trail**
  - ผู้อนุมัติสามารถกด `Approve`, `Reject` หรือ **`Return`** (ส่งกลับแก้ไขพร้อมระบุเหตุผล) ได้ โดยเมื่อผู้ร้องขอแก้ไขและส่งใหม่ ระบบจะเพิ่มเลข `revision_no` และเก็บประวัติรอบก่อนหน้าไว้ครบถ้วน
  - บันทึกทุกการกระทำใน `request_audit_logs` แบบ Append-only เพื่อการตรวจสอบย้อนหลัง
- **Event-Driven Async Email Notification & Manual Retry**
  - ส่งอีเมลแจ้งเตือนผ่าน Background Task ทุกครั้งที่สถานะเปลี่ยน โดยส่งเฉพาะผู้ที่เกี่ยวข้อง (**Requester + Previous Approvers + Current Approver**) พร้อม Deep Link เปิดหน้าเอกสารได้ทันที
  - บันทึกประวัติใน `notification_logs` พร้อมรองรับการกด **Resend (ส่งซ้ำรายรายการ)** และ **Retry Failed (ส่งซ้ำที่ล้มเหลวทั้งหมด)** จากหน้าจอได้ทันที
- **Decoupled Master Data (Mock-Ready)**
  - มีระบบ Seed ข้อมูลจำลองโครงสร้างองค์กรและพนักงาน (~12 ตำแหน่ง 5 แผนก) พร้อมหน้า **Org Chart Viewer** และออกแบบโครงสร้างแบบ Adapter ให้พร้อมต่อการเชื่อมระบบจริงใน Phase ถัดไป

> อ่านรายละเอียดสถาปัตยกรรมระบบ, ER Diagram, State Diagram และ REST API Design เพิ่มเติมได้ที่ [docs/SYSTEM_DESIGN.md](docs/SYSTEM_DESIGN.md)

---

## 3. เครื่องมือและเทคโนโลยีที่เลือกใช้งาน (Tech Stack)

| เลเยอร์ (Layer) | เทคโนโลยีที่เลือกใช้ | เหตุผลในการเลือกใช้งาน |
| :--- | :--- | :--- |
| **Frontend** | **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **Lucide React** | โครงสร้าง Routing ชัดเจน, Type Safety ลดข้อผิดพลาดฝั่ง UI และพัฒนา Responsive Dashboard / Workflow Stepper ได้รวดเร็ว |
| **Backend API** | **Python 3.12**, **FastAPI**, **Pydantic v2**, **PyJWT**, **Uvicorn** | ประสิทธิภาพสูง, มี Data Validation ที่เข้มงวด และสร้างเอกสาร OpenAPI / Swagger (`/docs`) ให้อัตโนมัติ |
| **ORM & Migration** | **SQLAlchemy 2.0**, **Alembic**, **psycopg 3** | จัดการ Relational Models, ACID Transaction, Optimistic Locking และ Schema Versioning ได้อย่างเป็นระบบ |
| **Database** | **PostgreSQL 16** | เด่นเรื่องความถูกต้องของข้อมูล (ACID) พร้อมคอลัมน์ **`JSONB`** ที่รองรับข้อมูลฟอร์มเอกสารหลากหลายประเภทและพร้อมต่อยอดสู่ Dynamic Form Builder |
| **Email Dev Server** | **Mailpit** (SMTP + Web UI) | จำลองการส่งอีเมลแจ้งเตือนจริงในเครื่อง Local พร้อมหน้า Web UI ตรวจสอบอีเมลทุกฉบับโดยไม่รบกวนอีเมลจริง และสลับเป็น SMTP องค์กรผ่าน `.env` ได้ทันที |
| **Infrastructure & Test** | **Docker & Docker Compose**, **Pytest**, **HTTPX** | รันทุก Service (`postgres`, `mailpit`, `backend`, `frontend`) ได้ด้วยคำสั่งเดียว และทดสอบ Workflow Logic ได้อย่างอัตโนมัติ |

---

## 4. ตัวอย่างหน้าจอระบบ (Screenshots)

| Login (พร้อม Quick Switch User) |
| :---: |
| ![Login Page](docs/screenshots/phase-1/1_Login_page.png) |

| Dashboard | Request Detail & Workflow Stepper |
| :---: | :---: |
| ![Dashboard Page](docs/screenshots/phase-1/2_Dashboard_page.png) | ![Request Page](docs/screenshots/phase-1/3_Request_page.png) |

| Organization Chart | Email Notification Logs |
| :---: | :---: |
| ![Org Chart Page](docs/screenshots/phase-1/4_OrgChart_page.png) | ![Email Logs Page](docs/screenshots/phase-1/5_Email_Logs_page.png) |

| Mailpit (SMTP + Web UI) |
| :---: |
| ![Mailpit](docs/screenshots/phase-1/6_Mailpit.png) |

---

## 5. โครงสร้างโปรเจค (Project Structure)

```text
Workflow-And-Authorization-System/
├── backend/                   # FastAPI, SQLAlchemy 2.0, Alembic, Workflow Engine, Pytest
│   ├── alembic/               # Database migration scripts
│   ├── app/
│   │   ├── api/               # REST API endpoints (auth, org, workflows, requests, admin)
│   │   ├── core/              # Config, database session, JWT & security utilities
│   │   ├── models/            # SQLAlchemy ORM models
│   │   ├── schemas/           # Pydantic v2 request/response schemas
│   │   └── services/          # Workflow engine, notification service, seed mock data
│   ├── tests/                 # Unit tests for workflow & notification logic
│   └── pytest.ini             # Pytest configuration
├── frontend/                  # Next.js 15 (App Router, Standalone), TypeScript, Tailwind CSS
│   └── src/
│       ├── app/               # Pages (login, dashboard, requests, org-chart, notifications)
│       ├── components/        # Shared UI & state (AppContext, AppShell, ConfirmModal, StatusBadge, Forms)
│       └── lib/               # API client, TypeScript types, form configs & attachment rules
├── docs/                      # เอกสารออกแบบระบบ (SYSTEM_DESIGN.md) และภาพหน้าจอ (screenshots/)
├── docker-compose.yml         # Orchestration สำหรับ postgres, mailpit, backend, frontend
├── .env.example               # ตัวอย่างไฟล์ตั้งค่า Environment Variables
└── README.md
```

---

## 6. การติดตั้งและเริ่มใช้งาน (Quick Start)

### ข้อกำหนดเบื้องต้น (Prerequisites)
- [Docker](https://www.docker.com/) และ Docker Compose

### ขั้นตอนการรันระบบ

1. **Clone โปรเจค**
   ```bash
   git clone https://github.com/PD-Mek/Workflow-And-Authorization-System.git
   cd Workflow-And-Authorization-System
   ```

2. **ตั้งค่าไฟล์ Environment** *(Optional — มีค่า Default ใน `docker-compose.yml` พร้อมรันทันที)*
   ```bash
   cp .env.example .env
   ```

3. **Build และรันทุก Service ด้วยคำสั่งเดียว**
   ```bash
   docker compose up --build
   ```
   > เมื่อ Backend เริ่มทำงาน ระบบจะรัน Database Migration และ Seed ข้อมูล Mock Org Chart + พนักงาน + 3 Workflow Templates ให้อัตโนมัติ

4. **เข้าใช้งานระบบผ่าน Browser**
   - **Web Application:** http://localhost:3000
   - **FastAPI Swagger Docs:** http://localhost:8000/docs
   - **Mailpit (ดูอีเมลแจ้งเตือนที่ระบบส่งออกจริง):** http://localhost:8025

---

## 7. ข้อมูลทดสอบและตัวอย่าง Flow (Mock Accounts & Scenarios)

รหัสผ่านทุกบัญชีคือ `password123` *(หรือใช้ปุ่ม **Quick Switch User** บนหน้า Login เพื่อสลับบทบาททดสอบได้ทันที)*

| Username | ชื่อ-นามสกุล | ตำแหน่ง | แผนก | บทบาทในระบบ |
| :--- | :--- | :--- | :--- | :--- |
| `karn.ops` | กานต์ วงศ์สุวรรณ | Operations Staff | Operations | Employee (ผู้ร้องขอตัวอย่าง) |
| `suda.ops` | สุดา ใจดี | Operations Supervisor | Operations | Manager (Line Manager) |
| `wichai.ops` | วิชัย มั่นคง | Operations Manager | Operations | Department Head |
| `thana.it` | ธนา เทคโนโลยี | IT Manager | IT | Department Head / Admin |
| `panithan.it` | ปณิธาน ศรีสุข | SAP Specialist | IT | Workflow Admin / SAP Executor |
| `malee.fin` | มาลี การเงิน | Finance Manager | Finance | Department Head |
| `somchai.md` | สมชาย บริหาร | Managing Director | Executive | Executive Approver |
| `pim.hr` | พิมพ์ บุคคล | HR Manager | HR | Department Head |

### ตัวอย่าง 3 Flow สำหรับทดสอบ
1. **Leave / OT Request (ภายในแผนกเดียว):**  
   `karn.ops` ส่งคำร้อง → `suda.ops` (Line Manager) → `wichai.ops` (Dept Head)
2. **SAP Authorization Request (ข้ามแผนก):**  
   `karn.ops` ส่งคำร้อง → `suda.ops` → `wichai.ops` → `thana.it` (IT Head) → `panithan.it` (SAP Specialist)
3. **Purchase Requisition (ข้ามแผนกตามเงื่อนไขวงเงิน):**
   - วงเงิน ≤ 50,000 บาท: `Line Manager` → `malee.fin` (Finance Head)
   - วงเงิน > 50,000 บาท: `Line Manager` → `malee.fin` (Finance Head) → `somchai.md` (MD)

---

## 8. แผนการพัฒนาต่อยอด (Roadmap)

| เฟส (Phase) | ขอบเขตฟีเจอร์หลัก (Features) | สถานะ (Status) | วันที่ Release |
| :--- | :--- | :---: | :---: |
| **Phase 1: Core System** | ฟอร์มมาตรฐาน 3 ประเภท, Sequential & Conditional Workflow, Intra/Cross-Department Approval, Return for Revision, Audit Trail, Email Notification (Mailpit), Org Chart Viewer | ✅ Released | 2026-12-16 |
| **Phase 2: Enterprise Expansion** | Dynamic Form Builder, Parallel Approval, Delegation / Substitute Approver, Admin Re-assign & Auto-escalation | Planned | TBD |

---

## 9. ผู้จัดทำ (Author)

- **Panithan (PD-Mek) Deesamer**
- **GitHub:** [github.com/PD-Mek](https://github.com/PD-Mek)
- **Repository:** [github.com/PD-Mek/Workflow-And-Authorization-System](https://github.com/PD-Mek/Workflow-And-Authorization-System)