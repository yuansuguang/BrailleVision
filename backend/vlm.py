"""Local-only Qwen inference. The API serializes access to the shared model."""
import json
from contextlib import nullcontext
from functools import lru_cache
from pathlib import Path

import torch
from transformers import AutoModelForImageTextToText, AutoProcessor

from .recognition import LORA_PATH, QWEN_PATH, Unavailable

PROMPT = "这张图片是英文盲文。请直接转写为英文小写字母，每行对应一行，仅输出英文转写，不要解释。"


class Reader:
    def __init__(self):
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.processor = AutoProcessor.from_pretrained(QWEN_PATH, local_files_only=True)
        self.model = AutoModelForImageTextToText.from_pretrained(
            QWEN_PATH, local_files_only=True,
            dtype=torch.bfloat16 if self.device == "cuda" and torch.cuda.is_bf16_supported() else torch.float32,
        ).to(self.device).eval()
        self.has_adapter = False

    def load_adapter(self):
        from peft import PeftModel

        config = json.loads((LORA_PATH / "adapter_config.json").read_text(encoding="utf-8"))
        base = Path(config.get("base_model_name_or_path") or "").name.lower()
        if base and base not in {"qwen3.5-2b", QWEN_PATH.name.lower()}:
            raise Unavailable("LoRA 权重与当前 Qwen 基座不匹配，请检查适配器配置。")
        self.model = PeftModel.from_pretrained(self.model, str(LORA_PATH), local_files_only=True).eval()
        self.has_adapter = True

    def read(self, image, use_lora):
        if use_lora and not self.has_adapter:
            self.load_adapter()
        image = image.copy()
        image.thumbnail((896, 896))
        messages = [{"role": "user", "content": [{"type": "image"}, {"type": "text", "text": PROMPT}]}]
        prompt = self.processor.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True, enable_thinking=False,
        )
        inputs = self.processor(text=[prompt], images=[image], return_tensors="pt").to(self.device)
        context = self.model.disable_adapter() if self.has_adapter and not use_lora else nullcontext()
        with context, torch.inference_mode():
            tokenizer = self.processor.tokenizer
            tokens = self.model.generate(
                **inputs, do_sample=False, max_new_tokens=1024, max_time=40,
                repetition_penalty=1.12, pad_token_id=tokenizer.pad_token_id,
                eos_token_id=[tokenizer.eos_token_id, self.model.config.text_config.eos_token_id],
            )
        generated = tokens[0, inputs.input_ids.shape[-1]:]
        if generated.numel() and generated[-1].item() not in self.processor.tokenizer.all_special_ids:
            raise Unavailable("模型在时限或长度上限内未完成转写，请分段拍摄或切换到 YOLOv8s。")
        return self.processor.decode(generated, skip_special_tokens=True, clean_up_tokenization_spaces=False)


@lru_cache(maxsize=1)
def reader():
    return Reader()


def transcribe(image, use_lora):
    return reader().read(image, use_lora)
