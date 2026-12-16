"""Entry point: loads the model once and puts the modules' routes together."""
import os
import threading

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402

from core import security  # noqa: E402  (reads env, so it must come after load_dotenv)
from modules.analysis.routes import analysis_router  # noqa: E402
from modules.counting.routes import counting_router  # noqa: E402
from modules.detection import VehicleDetector  # noqa: E402
from modules.streaming.live import streaming_router  # noqa: E402

app = FastAPI(title="SmartWay Traffic AI Engine", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def require_internal_secret(request: Request, call_next):
    if request.url.path not in security.PUBLIC_PATHS and not security.has_internal_secret(
        request.headers.get("x-internal-secret")
    ):
        return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=security.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
)

try:
    detector = VehicleDetector()  # fail loudly at startup if the model cannot load
    print("YOLOv8 Model Loaded Successfully")
except Exception as e:
    print(f"Model Load Failed: {e}")
    detector = None

# The model is loaded once. Only one analysis runs at a time and each starts
# from a clean state, so counts and tracking never mix.
analysis_lock = threading.Lock()


@app.get("/")
def root():
    return {"status": "AI Engine Online", "model_ready": detector is not None}


app.include_router(analysis_router(detector, analysis_lock))
app.include_router(streaming_router(detector, analysis_lock))
app.include_router(counting_router(detector, analysis_lock))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
