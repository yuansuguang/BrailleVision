"""BrailleVision same-origin web service. Run from the project root with python -m backend.app."""
import io
import threading
import time

from flask import Flask, jsonify, request, send_from_directory
from PIL import Image, ImageOps
from werkzeug.exceptions import RequestEntityTooLarge

from .recognition import ROOT, MODELS, Unavailable, recognize, unavailable_reason

MAX_BYTES = 15 * 1024 * 1024
app = Flask(__name__, static_folder=str(ROOT / "dist"), static_url_path="")
app.config.update(MAX_CONTENT_LENGTH=MAX_BYTES + 65536, MAX_FORM_PARTS=2)
# One shared detector and one VLM. Keep adapter selection and inference atomic.
detector_lock = threading.Lock()
vlm_lock = threading.Lock()


@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/health")
def health():
    return jsonify(models={name: unavailable_reason(name) or "ready" for name in MODELS})


@app.errorhandler(RequestEntityTooLarge)
def too_large(_):
    return jsonify(detail="图片超过 15 MiB，请缩小后上传。"), 413


def decode(data):
    with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
        if image.width * image.height > 50_000_000 or getattr(image, "is_animated", False):
            raise ValueError("Unsupported image size or animation")
        # Match the orientation of the browser's <img>, including mirrored EXIF values.
        ImageOps.exif_transpose(image, in_place=True)
        image.thumbnail((2560, 2560))
        return image.convert("RGB")


@app.post("/api/recognize")
def upload():
    start = time.perf_counter()
    model = request.form.get("model")
    file = request.files.get("image")
    if model not in MODELS or file is None:
        return jsonify(detail="请提供图片和有效的识读模型。"), 422
    data = file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise RequestEntityTooLarge()
    inference_lock = detector_lock if model == "yolo" else vlm_lock
    if not inference_lock.acquire(timeout=5):
        return jsonify(detail="模型正在识读其他照片，请稍后重试。"), 503
    try:
        try:
            image = decode(data)
        except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
            return jsonify(detail="请上传可读取的 JPG、PNG 或 WebP 静态图片，最多 5000 万像素。"), 422
        result = recognize(image, model)
        result["elapsedMs"] = round((time.perf_counter() - start) * 1000)
        return jsonify(result)
    except Unavailable as exc:
        return jsonify(detail=str(exc)), 503
    except Exception:
        app.logger.exception("Inference failed for %s", model)
        return jsonify(detail="模型推理失败，请重试或切换模型。"), 500
    finally:
        inference_lock.release()


if __name__ == "__main__":
    from waitress import serve

    print("BrailleVision http://127.0.0.1:8000", flush=True)
    serve(app, host="127.0.0.1", port=8000, max_request_body_size=17 * 1024 * 1024)
