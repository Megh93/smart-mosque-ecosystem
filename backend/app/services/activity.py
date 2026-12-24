"""Turns raw audit-log rows into short readable sentences for the dashboard."""


def describe(action: str, meta: dict | None) -> str:
    meta = meta or {}
    if action == "mosque.created":
        return "Registered the mosque"
    if action == "mosque.updated":
        fields = [str(f) for f in meta.get("fields", [])]
        if fields == ["time_adjustments"]:
            return "Changed adhan time adjustments"
        if fields:
            return "Updated mosque details: " + ", ".join(f.replace("_", " ") for f in fields)
        return "Updated mosque details"
    if action == "prayer_schedule.updated":
        prayers = [str(p).capitalize() for p in meta.get("prayers", [])]
        if prayers:
            return "Updated iqamah times: " + ", ".join(prayers)
        return "Updated iqamah times"
    if action in ("campaign.created", "campaign.updated"):
        verb = "Created" if action.endswith("created") else "Updated"
        title = meta.get("title")
        return f"{verb} campaign: {title}" if title else f"{verb} a campaign"
    if action in ("donation.recorded", "donation.voided"):
        verb = "Recorded" if action.endswith("recorded") else "Voided"
        receipt = meta.get("receipt_no")
        return f"{verb} donation {receipt}" if receipt else f"{verb} a donation"
    if action in ("expense.recorded", "expense.voided"):
        verb = "Recorded" if action.endswith("recorded") else "Voided"
        category = meta.get("category")
        return f"{verb} an expense ({category})" if category else f"{verb} an expense"
    return action.replace(".", " ").replace("_", " ").capitalize()
