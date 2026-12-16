from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models import DocumentType, Employee
from app.services.notification import collect_scoped_recipients
from app.services.seed import seed_mock_data
from app.services import workflow as wf_service


def _make_test_db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSession()
    seed_mock_data(db)
    return db


def test_cross_department_sap_auth_routing_and_scoped_notifications():
    db = _make_test_db()
    try:
        karn = db.scalar(select(Employee).where(Employee.emp_code == "EMP011"))
        sap_doc = db.scalar(select(DocumentType).where(DocumentType.code == "SAP_AUTH"))
        assert karn is not None and sap_doc is not None

        _, steps = wf_service.resolve_workflow_steps(db, sap_doc.id, karn, {"sap_system": "S/4HANA PRD"})
        approver_codes = [s["approver"].emp_code for s in steps]
        # Line Mgr (suda EMP006) -> Dept Head (wichai EMP002) -> IT Head (thana EMP003) -> SAP Specialist (panithan EMP007)
        assert approver_codes == ["EMP006", "EMP002", "EMP003", "EMP007"]

        req = wf_service.create_request(
            db=db,
            requester=karn,
            document_type_id=sap_doc.id,
            title="ขอสิทธิ์ SAP MM01/ME21N",
            priority="NORMAL",
            form_data={"sap_system": "S/4HANA PRD", "requested_roles": "Z_MM_BUYER"},
            submit_immediately=True,
            background_tasks=None,
        )
        assert req.status == "IN_REVIEW"
        assert req.current_step_order == 1

        # Scoped recipients on SUBMIT: only Requester (karn) + Current Approver (suda), NOT wichai/thana/panithan
        suda = db.scalar(select(Employee).where(Employee.emp_code == "EMP006"))
        recipients = collect_scoped_recipients(req, "SUBMITTED", suda.email, suda.full_name)
        emails = {r.email for r in recipients}
        assert emails == {karn.email, suda.email}
    finally:
        db.close()


def test_conditional_purchase_requisition_amount_threshold():
    db = _make_test_db()
    try:
        karn = db.scalar(select(Employee).where(Employee.emp_code == "EMP011"))
        pr_doc = db.scalar(select(DocumentType).where(DocumentType.code == "PURCHASE_REQ"))

        _, steps_low = wf_service.resolve_workflow_steps(db, pr_doc.id, karn, {"total_amount": 30000})
        assert [s["approver"].emp_code for s in steps_low] == ["EMP006", "EMP004"]

        _, steps_high = wf_service.resolve_workflow_steps(db, pr_doc.id, karn, {"total_amount": 75000})
        assert [s["approver"].emp_code for s in steps_high] == ["EMP006", "EMP004", "EMP001"]
    finally:
        db.close()


def test_return_for_revision_and_resubmit_increments_revision():
    db = _make_test_db()
    try:
        karn = db.scalar(select(Employee).where(Employee.emp_code == "EMP011"))
        suda = db.scalar(select(Employee).where(Employee.emp_code == "EMP006"))
        leave_doc = db.scalar(select(DocumentType).where(DocumentType.code == "LEAVE_OT"))

        req = wf_service.create_request(
            db=db,
            requester=karn,
            document_type_id=leave_doc.id,
            title="ขอลาพักร้อน 2 วัน",
            priority="NORMAL",
            form_data={"request_subtype": "Annual Leave", "hours_or_days": "2 days"},
            submit_immediately=True,
            background_tasks=None,
        )
        assert req.revision_no == 1

        req = wf_service.return_request(db, req, suda, comment="กรุณาระบุวันที่ลาให้ชัดเจน", background_tasks=None)
        assert req.status == "RETURNED"

        req.form_data = {"request_subtype": "Annual Leave", "start_date": "2026-12-20", "end_date": "2026-12-21"}
        db.commit()

        req = wf_service.submit_request(db, req, karn, background_tasks=None)
        assert req.status == "IN_REVIEW"
        assert req.revision_no == 2
        assert req.current_step_order == 1
        # Revision 1 steps are preserved alongside Revision 2 steps
        revisions = {s.revision_no for s in req.approval_steps}
        assert revisions == {1, 2}
    finally:
        db.close()
