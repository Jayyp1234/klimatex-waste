"""Sorting check from a photo (PRD 'AI and analytics' section 2).

Fast path: zero-shot CLIP over our 7 classes (pip install torch open_clip_torch pillow).
Full path: fine-tune MobileNetV3/EfficientNet-B0 on TrashNet + TACO + Garbage V2 mapped to these classes,
then on 200-500 Lagos photos; report accuracy + confusion matrix on the Lagos test set; export TFLite/ONNX.
The model assists; the collector confirms low-confidence results; the scale sets the weight, never the model.
"""
import io
from functools import lru_cache

PROMPTS = {
    "organic_food": "a photo of food scraps and peels",
    "organic_garden": "a photo of leaves and garden waste",
    "plastic": "a photo of plastic bottles, sachets and nylon bags",
    "paper": "a photo of cardboard, cartons and paper",
    "metal": "a photo of drink cans and metal tins",
    "glass": "a photo of glass bottles and jars",
    "ewaste": "a photo of old phones, batteries and electronic waste",
    "residual": "a photo of diapers, dirt and mixed rubbish",
}


class ModelUnavailable(RuntimeError):
    pass


@lru_cache
def _load():
    try:
        import torch, open_clip  # noqa: F401
    except ImportError as e:
        raise ModelUnavailable("Install torch + open_clip_torch, or plug in the fine-tuned model here") from e
    import open_clip
    model, _, preprocess = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k")
    tok = open_clip.get_tokenizer("ViT-B-32")
    return model.eval(), preprocess, tok


def predict(image_bytes: bytes) -> dict:
    import torch
    from PIL import Image
    model, preprocess, tok = _load()
    img = preprocess(Image.open(io.BytesIO(image_bytes)).convert("RGB")).unsqueeze(0)
    with torch.no_grad():
        im = model.encode_image(img)
        tx = model.encode_text(tok(list(PROMPTS.values())))
        im, tx = im / im.norm(dim=-1, keepdim=True), tx / tx.norm(dim=-1, keepdim=True)
        probs = (100 * im @ tx.T).softmax(dim=-1)[0].tolist()
    return {c: round(p, 4) for c, p in zip(PROMPTS, probs)}
