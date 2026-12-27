from __future__ import annotations

import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import get_engine
from app.routers import ai, auth, canvas, movies

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("movie_recommend.api")


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="MovieRecommendation API",
        version="0.1.0",
        description="Zero-Effort Movie Diary, 2-Level Interactive Canvas & Hybrid AI Recommendation API",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_logging_middleware(request: Request, call_next):
        req_id = str(uuid.uuid4())[:8]
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
        response.headers["X-Request-Id"] = req_id
        logger.info(
            "req_id=%s method=%s path=%s status=%s ms=%.1f",
            req_id,
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
        return response

    @app.get("/api/health", tags=["health"])
    def health():
        from fastapi.responses import JSONResponse

        db_ok = False
        try:
            engine = get_engine()
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            db_ok = True
        except Exception:
            db_ok = False
        body = {
            "status": "ok" if db_ok else "degraded",
            "db": "ok" if db_ok else "error",
            "service": "movie-recommend-api",
        }
        return JSONResponse(content=body, status_code=200 if db_ok else 503)

    app.include_router(auth.router)
    app.include_router(movies.router)
    app.include_router(canvas.router)
    app.include_router(ai.router)
    return app


app = create_app()
