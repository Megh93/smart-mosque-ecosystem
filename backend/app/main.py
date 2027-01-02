from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401  (registers all models)
from app.core.config import settings
from app.routers import auth, dashboard, events, finance, members, mosques, prayer

app = FastAPI(title="Smart Mosque Ecosystem API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(members.router)
app.include_router(mosques.router)
app.include_router(prayer.router)
app.include_router(dashboard.router)
app.include_router(finance.router)
app.include_router(events.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
