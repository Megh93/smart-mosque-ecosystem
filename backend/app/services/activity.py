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
    if action in ("event.created", "event.updated", "event.cancelled"):
        verb = {"event.created": "Created", "event.updated": "Updated", "event.cancelled": "Cancelled"}[action]
        title = meta.get("title")
        return f"{verb} event: {title}" if title else f"{verb} an event"
    if action == "member.join_requested":
        return "Requested to join the mosque"
    if action == "member.approved":
        role = str(meta.get("role", "member")).replace("_", " ")
        return f"Approved a join request as {role}"
    if action == "member.rejected":
        return "Rejected a join request"
    if action == "member.updated":
        parts = []
        if meta.get("role"):
            parts.append("role " + str(meta["role"]).replace("_", " "))
        if meta.get("status"):
            parts.append("status " + str(meta["status"]))
        return "Changed a member: " + ", ".join(parts) if parts else "Changed a member"
    if action == "member.removed":
        return "Removed a member"
    if action == "member.left":
        return "A member left the mosque"
    return action.replace(".", " ").replace("_", " ").capitalize()
