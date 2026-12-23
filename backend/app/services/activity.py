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
    return action.replace(".", " ").replace("_", " ").capitalize()
