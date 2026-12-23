import os
import re
from functools import lru_cache
from pathlib import Path
from statistics import mean, median

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MODELS = ("yolo", "vlm-zero-shot", "vlm-lora")
YOLO_PATH = Path(os.getenv("BRAILLE_YOLO", ROOT.parent / "BrailleVision_YOLO_Code_Results"
                           / "BrailleVision_YOLO/models/YOLOv8s/best_B.pt"))
QWEN_PATH = Path(os.getenv("BRAILLE_QWEN", ROOT / "models/Qwen3.5-2B"))
LORA_PATH = Path(os.getenv("BRAILLE_LORA", ROOT / "models/lora"))
REVIEW_THRESHOLD = 0.6
os.environ.setdefault("YOLO_CONFIG_DIR", str(ROOT / ".runtime/yolo"))
os.environ.setdefault("MPLCONFIGDIR", str(ROOT / ".runtime/mpl"))
os.environ.setdefault("YOLO_OFFLINE", "true")
os.environ.setdefault("HF_HUB_OFFLINE", "1")


class Unavailable(RuntimeError):
    pass


def unavailable_reason(model):
    if model == "yolo":
        if not YOLO_PATH.is_file():
            return "未找到 YOLOv8s 权重 best_B.pt，请检查模型目录。"
    elif not (QWEN_PATH / "config.json").is_file() or not any(QWEN_PATH.glob("*.safetensors")):
        return "未安装 Qwen3.5-2B，请使用 YOLOv8s 或安装基座模型。"
    elif model == "vlm-lora" and not all((LORA_PATH / name).is_file() for name in
                                       ("adapter_config.json", "adapter_model.safetensors")):
        return "缺少 Qwen3.5-2B 的 LoRA 微调权重，请切换到其他模型。"
    return None


@lru_cache(maxsize=1)
def detector():
    Path(os.environ["YOLO_CONFIG_DIR"]).mkdir(parents=True, exist_ok=True)
    from ultralytics import YOLO

    return YOLO(str(YOLO_PATH))


def detect(image):
    bgr = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)
    filtered = cv2.bilateralFilter(bgr, 9, 75, 75)
    result = detector().predict(filtered, imgsz=800, conf=0.35, augment=True, verbose=False, max_det=1200)[0]
    return layout(result.boxes.data.tolist(), result.names, *image.size)


def layout(detections, names, width, height):
    """Group by height as in scripts/inference.py, then estimate the page's cell pitch."""
    cells = []
    for x, y, right, bottom, score, cls in detections:
        x, y = max(x, 0), max(y, 0)
        w, h = min(right, width) - x, min(bottom, height) - y
        if w > 0 and h > 0:
            cells.append((x + w / 2, y + h / 2, h, {
                "x": x / width, "y": y / height, "width": w / width, "height": h / height,
                "label": names[int(cls)], "confidence": score, "needsReview": score < REVIEW_THRESHOLD,
            }))
    if not cells:
        return "", [], []
    typical = median(cell[2] for cell in cells)
    rows = []
    for cell in sorted(cells, key=lambda c: c[1]):
        if not rows or cell[1] - rows[-1][-1][1] > typical * 0.6:
            rows.append([])
        rows[-1].append(cell)
    gaps = []
    for row in rows:
        row.sort(key=lambda c: c[0])
        gaps.extend(b[0] - a[0] for a, b in zip(row, row[1:]) if b[0] - a[0] > typical * 0.4)
    # Leave the baseline threshold in place for sparse images without a reliable pitch.
    space = min(typical * 1.7, median(gaps) * 1.55) if len(gaps) >= 4 else typical * 1.7
    texts, boxes, reviews = [], [], []
    for index, row in enumerate(rows):
        previous = None
        parts = []
        uncertain = 0
        for cx, _, _, box in row:
            if previous is not None and cx - previous > space:
                parts.append(" ")
            previous = cx
            parts.append(box["label"])
            box["line"] = index
            boxes.append(box)
            uncertain += box["needsReview"]
        texts.append("".join(parts))
        if uncertain:
            reviews.append({"line": index, "message": f"第 {index + 1} 行有 {uncertain} 个字符置信度较低，请核对。"})
    return "\n".join(texts), boxes, reviews


def retake_advice(image, text):
    gray = image.convert("L")
    gray.thumbnail((1200, 1200))
    pixels = np.asarray(gray)
    if pixels.mean() < 45:
        return "画面过暗，请从纸张侧面补光后重拍。"
    if pixels.std() < 2 or cv2.Laplacian(pixels, cv2.CV_32F).var() < 1:
        return "盲文凸点不清楚，请用侧光照亮纸面，对焦后重拍。"
    if not text.strip():
        return "没有识读到盲文，请拍清楚纸张正面的完整单栏盲文。"
    return None


def recognize(image, model):
    reason = unavailable_reason(model)
    if reason:
        raise Unavailable(reason)
    if model == "yolo":
        text, boxes, reviews = detect(image)
    else:
        from .vlm import transcribe

        text = transcribe(image, use_lora=model == "vlm-lora")
        boxes = []
        reviews = [{"line": i, "message": f"第 {i + 1} 行出现问号，请对照原图核对。"}
                   for i, value in enumerate(re.split(r"\r\n|\r|\n", text)) if "?" in value]

    lines = [{"line": i, "text": value} for i, value in enumerate(re.split(r"\r\n|\r|\n", text))] if text else []
    result = dict(model=model, text=text, boxes=boxes, reviews=reviews, lines=lines)
    if boxes:
        result["confidence"] = mean(box["confidence"] for box in boxes)
        for line in lines:
            line["confidence"] = mean(b["confidence"] for b in boxes if b["line"] == line["line"])
    advice = retake_advice(image, text)
    if advice:
        result["retake"] = advice
    return result
