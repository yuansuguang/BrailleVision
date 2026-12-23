import io
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from .app import MAX_BYTES, app, decode
from .recognition import layout


def photo(fmt="PNG", orientation=1):
    stream = io.BytesIO()
    exif = Image.Exif()
    exif[274] = orientation
    Image.new("RGB", (48, 32)).save(stream, fmt, exif=exif)
    return stream.getvalue()


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def post(self, image, model="yolo"):
        response = self.client.post("/api/recognize", data={
            "model": model, "image": (io.BytesIO(image), "photo.jpg"),
        })
        self.addCleanup(response.close)
        self.addCleanup(response.request.input_stream.close)
        return response

    def test_order_gap_clipping_and_review(self):
        rows = [[52, 11, 62, 31, .55, 1], [-1, 9, 9, 29, .92, 0],
                [84, 72, 104, 102, .9, 2], [0, 0, 0, 1, .9, 0]]
        text, boxes, reviews = layout(rows, ["a", "b", "c"], 100, 100)
        self.assertEqual(text, "a b\nc")
        self.assertEqual([b["line"] for b in boxes], [0, 0, 1])
        self.assertEqual([b["needsReview"] for b in boxes], [False, True, False])
        self.assertEqual(reviews[0]["line"], 0)
        for b in boxes:
            self.assertTrue(0 <= b["x"] < b["x"] + b["width"] <= 1)
            self.assertTrue(0 <= b["y"] < b["y"] + b["height"] <= 1)

    def test_formats_orientation_and_invalid_uploads(self):
        for fmt in ["PNG", "WEBP", "JPEG"]:
            self.assertEqual(decode(photo(fmt, 6)).size, (32, 48))
        self.assertEqual(self.post(photo("GIF")).status_code, 422)
        self.assertEqual(self.post(b"bad").status_code, 422)
        self.assertEqual(self.post(photo(), "other").status_code, 422)
        self.assertEqual(self.client.post("/api/recognize").status_code, 422)
        self.assertEqual(self.post(bytes(MAX_BYTES + 1)).status_code, 413)

    def test_regular_pitch_on_a_tall_cell_page(self):
        cells = [[x, 0, x + 22, 33, .86, 0] for x in [0, 26, 52, 104, 130]]
        self.assertEqual(layout(cells, ["a"], 160, 50)[0], "aaa aa")

    @patch("backend.recognition.unavailable_reason", return_value=None)
    @patch("backend.recognition.detect", return_value=("", [], []))
    def test_empty_result(self, *_):
        response = self.post(photo())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["text"], "")
        self.assertIn("过暗", response.json["retake"])
        self.assertIn("elapsedMs", response.json)

    @patch("backend.recognition.LORA_PATH", new=Path(__file__))
    @patch("backend.recognition.detect")
    def test_unavailable_adapter(self, detect):
        self.assertEqual(self.post(photo(), "vlm-lora").status_code, 503)
        detect.assert_not_called()

    @patch("backend.recognition.unavailable_reason", return_value=None)
    @patch("backend.vlm.transcribe", return_value="a  b\r\n ?c ")
    def test_vlm_preserves_raw_text(self, infer, _):
        for name in ("vlm-zero-shot", "vlm-lora"):
            result = self.post(photo(), name).json
            self.assertEqual(infer.call_args.kwargs["use_lora"], name == "vlm-lora")
            self.assertEqual(result["text"], "a  b\r\n ?c ")
            self.assertEqual(result["lines"][1]["text"], " ?c ")
            self.assertEqual(result["reviews"][0]["line"], 1)
            self.assertEqual(result["boxes"], [])
            self.assertNotIn("confidence", result)
