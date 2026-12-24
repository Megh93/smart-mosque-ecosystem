import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.tenant import TenantContext, get_tenant, require_roles
from app.db.session import get_db
from app.models.finance import (
    CampaignStatus,
    Donation,
    DonationCampaign,
    DonationCategory,
    DonationStatus,
    Expense,
    ExpenseCategory,
)
from app.models.mosque import MemberStatus, Mosque, MosqueMember, MosqueRole
from app.models.user import User
from app.schemas.finance import (
    CampaignCreate,
    CampaignOut,
    CampaignUpdate,
    CategoryTotal,
    DonationCreate,
    DonationOut,
    ExpenseCreate,
    ExpenseOut,
    FundBalance,
    MonthTotals,
    MyDonationOut,
    ReceiptOut,
    SummaryOut,
    Totals,
    VoidIn,
)
from app.services.audit import log_action
from app.services.finance import ZERO, month_keys, next_receipt_no, percent

router = APIRouter(prefix="/api/mosques/{mosque_id}", tags=["finance"])

# Only these roles may see or change financial records.
FIN = require_roles(MosqueRole.mosque_admin, MosqueRole.treasurer)
FIN_ROLES = (MosqueRole.mosque_admin, MosqueRole.treasurer)


def _ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def _is_fin(ctx: TenantContext) -> bool:
    return ctx.role is None or ctx.role in FIN_ROLES


def _live_donations(mosque_id):
    """Donations that count towards money: confirmed and not voided."""
    return (
        Donation.mosque_id == mosque_id,
        Donation.status == DonationStatus.confirmed,
        Donation.voided_at.is_(None),
    )


def _raised_map(db: Session, mosque_id) -> dict:
    rows = db.execute(
        select(Donation.campaign_id, func.sum(Donation.amount))
        .where(*_live_donations(mosque_id), Donation.campaign_id.is_not(None))
        .group_by(Donation.campaign_id)
    ).all()
    return {cid: total for cid, total in rows}


def _campaign_out(c: DonationCampaign, raised: Decimal | None) -> CampaignOut:
    raised = raised or ZERO
    return CampaignOut(
        id=c.id,
        title=c.title,
        description=c.description,
        target_amount=c.target_amount,
        start_date=c.start_date,
        end_date=c.end_date,
        status=c.status,
        raised=raised,
        percent=percent(raised, c.target_amount),
    )


# ---------------------------------------------------------------- campaigns
@router.post("/campaigns", response_model=CampaignOut, status_code=status.HTTP_201_CREATED)
def create_campaign(
    data: CampaignCreate,
    request: Request,
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    c = DonationCampaign(mosque_id=ctx.mosque_id, created_by=ctx.user.id, **data.model_dump())
    db.add(c)
    db.flush()
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="campaign.created",
        entity="donation_campaign", entity_id=c.id, meta={"title": c.title}, ip=_ip(request),
    )
    db.commit()
    db.refresh(c)
    return _campaign_out(c, None)


@router.get("/campaigns", response_model=list[CampaignOut])
def list_campaigns(ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    stmt = select(DonationCampaign).where(DonationCampaign.mosque_id == ctx.mosque_id)
    if not _is_fin(ctx):  # ordinary members never see drafts
        stmt = stmt.where(DonationCampaign.status != CampaignStatus.draft)
    campaigns = db.scalars(stmt.order_by(DonationCampaign.created_at.desc())).all()
    raised = _raised_map(db, ctx.mosque_id)
    return [_campaign_out(c, raised.get(c.id)) for c in campaigns]


@router.patch("/campaigns/{campaign_id}", response_model=CampaignOut)
def update_campaign(
    campaign_id: uuid.UUID,
    data: CampaignUpdate,
    request: Request,
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    c = db.scalar(
        select(DonationCampaign).where(
            DonationCampaign.id == campaign_id, DonationCampaign.mosque_id == ctx.mosque_id
        )
    )
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Campaign not found")
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(c, field, value)
    if c.start_date and c.end_date and c.end_date < c.start_date:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "end_date must not be before start_date")
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="campaign.updated",
        entity="donation_campaign", entity_id=c.id,
        meta={"title": c.title, "fields": list(changes)}, ip=_ip(request),
    )
    db.commit()
    db.refresh(c)
    return _campaign_out(c, _raised_map(db, ctx.mosque_id).get(c.id))


# ---------------------------------------------------------------- donations
@router.post("/donations", response_model=DonationOut, status_code=status.HTTP_201_CREATED)
def record_donation(
    data: DonationCreate,
    request: Request,
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    donated_at = data.donated_at or now
    if donated_at > now + timedelta(days=1):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "donated_at cannot be in the future")

    if data.campaign_id:
        campaign = db.scalar(
            select(DonationCampaign).where(
                DonationCampaign.id == data.campaign_id, DonationCampaign.mosque_id == ctx.mosque_id
            )
        )
        if not campaign:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Campaign not found")
        if campaign.status != CampaignStatus.active:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Campaign is not accepting donations")

    donor_user_id, donor_name = None, data.donor_name
    if data.donor_email:
        donor = db.scalar(
            select(User)
            .join(MosqueMember, MosqueMember.user_id == User.id)
            .where(
                User.email == data.donor_email.lower(),
                MosqueMember.mosque_id == ctx.mosque_id,
                MosqueMember.status == MemberStatus.active,
            )
        )
        if not donor:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "No active member of this mosque has that email")
        donor_user_id = donor.id
        donor_name = donor_name or donor.full_name

    donation = Donation(
        mosque_id=ctx.mosque_id,
        campaign_id=data.campaign_id,
        donor_user_id=donor_user_id,
        donor_name=donor_name,
        is_anonymous=data.is_anonymous,
        category=data.category,
        amount=data.amount,
        method=data.method,
        reference=data.reference,
        status=DonationStatus.confirmed,
        receipt_no=next_receipt_no(db, ctx.mosque_id, donated_at.year),
        donated_at=donated_at,
        notes=data.notes,
        recorded_by=ctx.user.id,
    )
    db.add(donation)
    db.flush()
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="donation.recorded",
        entity="donation", entity_id=donation.id,
        meta={"receipt_no": donation.receipt_no, "amount": str(donation.amount), "category": donation.category.value},
        ip=_ip(request),
    )
    db.commit()
    db.refresh(donation)
    return donation


@router.get("/donations", response_model=list[DonationOut])
def list_donations(
    campaign_id: uuid.UUID | None = None,
    category: DonationCategory | None = None,
    include_voided: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    stmt = select(Donation).where(Donation.mosque_id == ctx.mosque_id)
    if campaign_id:
        stmt = stmt.where(Donation.campaign_id == campaign_id)
    if category:
        stmt = stmt.where(Donation.category == category)
    if not include_voided:
        stmt = stmt.where(Donation.voided_at.is_(None))
    return db.scalars(stmt.order_by(Donation.donated_at.desc(), Donation.created_at.desc()).limit(limit).offset(offset)).all()


@router.get("/donations/mine", response_model=list[MyDonationOut])
def my_donations(ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)):
    return db.scalars(
        select(Donation)
        .where(Donation.mosque_id == ctx.mosque_id, Donation.donor_user_id == ctx.user.id)
        .order_by(Donation.donated_at.desc())
    ).all()


@router.get("/donations/{donation_id}/receipt", response_model=ReceiptOut)
def donation_receipt(
    donation_id: uuid.UUID, ctx: TenantContext = Depends(get_tenant), db: Session = Depends(get_db)
):
    d = db.scalar(select(Donation).where(Donation.id == donation_id, Donation.mosque_id == ctx.mosque_id))
    fin = _is_fin(ctx)
    # 404 (not 403) so members cannot probe which receipts exist
    if not d or (not fin and d.donor_user_id != ctx.user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Receipt not found")
    mosque = db.get(Mosque, ctx.mosque_id)
    campaign = db.get(DonationCampaign, d.campaign_id) if d.campaign_id else None
    recorder = db.get(User, d.recorded_by) if d.recorded_by else None
    return ReceiptOut(
        receipt_no=d.receipt_no,
        mosque_name=mosque.name,
        mosque_address=mosque.address,
        currency=mosque.currency,
        donor_name=d.donor_name or "Anonymous donor",
        amount=d.amount,
        category=d.category,
        method=d.method,
        reference=d.reference,
        donated_at=d.donated_at,
        campaign_title=campaign.title if campaign else None,
        recorded_by_name=recorder.full_name if recorder else None,
        voided=d.voided_at is not None,
        void_reason=d.void_reason if fin else None,
    )


@router.post("/donations/{donation_id}/void", response_model=DonationOut)
def void_donation(
    donation_id: uuid.UUID,
    data: VoidIn,
    request: Request,
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    d = db.scalar(
        select(Donation).where(Donation.id == donation_id, Donation.mosque_id == ctx.mosque_id).with_for_update()
    )
    if not d:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Donation not found")
    if d.voided_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Donation is already voided")
    d.voided_at = datetime.now(timezone.utc)
    d.voided_by = ctx.user.id
    d.void_reason = data.reason.strip()
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="donation.voided",
        entity="donation", entity_id=d.id,
        meta={"receipt_no": d.receipt_no, "reason": d.void_reason}, ip=_ip(request),
    )
    db.commit()
    db.refresh(d)
    return d


# ----------------------------------------------------------------- expenses
@router.post("/expenses", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def record_expense(
    data: ExpenseCreate,
    request: Request,
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    mosque = db.get(Mosque, ctx.mosque_id)
    today = datetime.now(ZoneInfo(mosque.timezone)).date()
    spent_at = data.spent_at or today
    if spent_at > today + timedelta(days=1):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "spent_at cannot be in the future")
    e = Expense(
        mosque_id=ctx.mosque_id,
        category=data.category,
        fund=data.fund,
        amount=data.amount,
        description=data.description.strip(),
        payee=data.payee,
        reference=data.reference,
        spent_at=spent_at,
        recorded_by=ctx.user.id,
    )
    db.add(e)
    db.flush()
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="expense.recorded",
        entity="expense", entity_id=e.id,
        meta={"category": e.category.value, "amount": str(e.amount)}, ip=_ip(request),
    )
    db.commit()
    db.refresh(e)
    return e


@router.get("/expenses", response_model=list[ExpenseOut])
def list_expenses(
    category: ExpenseCategory | None = None,
    include_voided: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    stmt = select(Expense).where(Expense.mosque_id == ctx.mosque_id)
    if category:
        stmt = stmt.where(Expense.category == category)
    if not include_voided:
        stmt = stmt.where(Expense.voided_at.is_(None))
    return db.scalars(stmt.order_by(Expense.spent_at.desc(), Expense.created_at.desc()).limit(limit).offset(offset)).all()


@router.post("/expenses/{expense_id}/void", response_model=ExpenseOut)
def void_expense(
    expense_id: uuid.UUID,
    data: VoidIn,
    request: Request,
    ctx: TenantContext = Depends(FIN),
    db: Session = Depends(get_db),
):
    e = db.scalar(
        select(Expense).where(Expense.id == expense_id, Expense.mosque_id == ctx.mosque_id).with_for_update()
    )
    if not e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found")
    if e.voided_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Expense is already voided")
    e.voided_at = datetime.now(timezone.utc)
    e.voided_by = ctx.user.id
    e.void_reason = data.reason.strip()
    log_action(
        db, actor_id=ctx.user.id, mosque_id=ctx.mosque_id, action="expense.voided",
        entity="expense", entity_id=e.id,
        meta={"category": e.category.value, "reason": e.void_reason}, ip=_ip(request),
    )
    db.commit()
    db.refresh(e)
    return e


# ------------------------------------------------------------------ summary
@router.get("/finance/summary", response_model=SummaryOut)
def finance_summary(ctx: TenantContext = Depends(FIN), db: Session = Depends(get_db)):
    mosque = db.get(Mosque, ctx.mosque_id)
    tz = mosque.timezone
    live_exp = (Expense.mosque_id == ctx.mosque_id, Expense.voided_at.is_(None))

    income_by_fund = {
        c.value: t
        for c, t in db.execute(
            select(Donation.category, func.sum(Donation.amount))
            .where(*_live_donations(ctx.mosque_id))
            .group_by(Donation.category)
        ).all()
    }
    expense_by_fund = {
        f.value: t
        for f, t in db.execute(
            select(Expense.fund, func.sum(Expense.amount)).where(*live_exp).group_by(Expense.fund)
        ).all()
    }
    expense_by_cat = db.execute(
        select(Expense.category, func.sum(Expense.amount)).where(*live_exp).group_by(Expense.category)
    ).all()

    in_month = func.to_char(func.timezone(tz, Donation.donated_at), "YYYY-MM")
    out_month = func.to_char(Expense.spent_at, "YYYY-MM")
    month_in = dict(
        db.execute(
            select(in_month, func.sum(Donation.amount))
            .where(*_live_donations(ctx.mosque_id))
            .group_by(in_month)
        ).all()
    )
    month_out = dict(
        db.execute(
            select(out_month, func.sum(Expense.amount)).where(*live_exp).group_by(out_month)
        ).all()
    )

    now = datetime.now(ZoneInfo(tz))
    monthly = []
    for key in month_keys(now.year, now.month, 6):
        i, o = month_in.get(key, ZERO), month_out.get(key, ZERO)
        monthly.append(MonthTotals(month=key, income=i, expenses=o, balance=i - o))

    funds = []
    for f in DonationCategory:
        i, o = income_by_fund.get(f.value, ZERO), expense_by_fund.get(f.value, ZERO)
        if i or o:
            funds.append(FundBalance(fund=f.value, income=i, expenses=o, balance=i - o))

    total_in = sum(income_by_fund.values(), ZERO)
    total_out = sum(expense_by_fund.values(), ZERO)
    this_month = monthly[-1]
    return SummaryOut(
        currency=mosque.currency,
        all_time=Totals(income=total_in, expenses=total_out, balance=total_in - total_out),
        this_month=Totals(income=this_month.income, expenses=this_month.expenses, balance=this_month.balance),
        by_fund=funds,
        expense_by_category=[CategoryTotal(category=c.value, total=t) for c, t in expense_by_cat],
        monthly=monthly,
    )
