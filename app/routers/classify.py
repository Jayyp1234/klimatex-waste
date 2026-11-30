"""POST /classify: photo -> class probabilities + contamination flag (FR-7, FR-8)."""
from fastapi import APIRouter, UploadFile, File, HTTPException
from ..config import settings
from ..core.fraud import photo_hash
from ml.sorting import classify as model

router = APIRouter(tags=["ai"])


@router.post("/classify")
async def classify(photo: UploadFile = File(...), declared_class: str | None = None):
    data = await photo.read()
    try:
        probs = model.predict(data)
    except model.ModelUnavailable as e:
        raise HTTPException(503, str(e))
    top = max(probs, key=probs.get)
    contaminated = declared_class is not None and top != declared_class and probs[top] >= settings.sorting_threshold
    return {"class_probs": probs, "top_class": top, "confidence": probs[top],
            "needs_confirmation": probs[top] < settings.sorting_threshold,  # the model assists, never decides alone
            "contamination_flag": contaminated, "photo_hash": photo_hash(data)}
