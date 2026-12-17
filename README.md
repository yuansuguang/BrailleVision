# BrailleVision

BrailleVision 是《深度学习基础与应用》的网页原型，用于把正面、单栏的非缩写英文盲文纸页转写成普通文本，并对照照片核查。前端使用 TypeScript、React 和 Vite。

## 本地运行

需要 Node.js 20.19+ 或 22.12+。

```bash
npm ci
npm run dev
```

打开终端显示的本地地址。默认进入演示模式，可切换「清晰页」和「阴影页」，查看示例转写、字符框和重拍提示。示例图片是按六点字母绘制的合成纸页，页面里的示例转写来自固定样本。自己上传或拍摄的照片在演示模式下可以预览。

YOLO 结果可开启「字符框」，也可以点选某一行以定位原图。VLM 结果可带逐行疑难标记。修订在当前结果中保留。可在原始转写与修订文本之间切换，复制当前显示的文本。切换照片、模型或重新识读会载入新结果。

## 接入推理服务

复制 `.env.example` 为 `.env.local`，将 `VITE_RECOGNITION_URL` 设为服务地址，例如 `/api/recognize`，再重启开发服务或重新构建。前端可与 API 通过同一个域名部署，跨域部署时由 API 配置允许前端来源。相机权限需要 localhost 或 HTTPS。环境变量对浏览器可见，服务端凭据应配置在后端。

前端请求使用 `POST multipart/form-data`。

| 字段 | 值 |
| --- | --- |
| `image` | 原始 JPG、PNG 或 WebP 文件，最大 15 MiB |
| `model` | `yolo`、`vlm-zero-shot` 或 `vlm-lora` |

后端按 `model` 选择 YOLOv8s、Qwen3.5-2B 零样本或 Qwen3.5-2B LoRA。响应格式为 `application/json`。

```json
{
  "text": "the garden is quiet\nlight falls on the lea?es",
  "boxes": [
    { "x": 0.20, "y": 0.35, "width": 0.025, "height": 0.045, "label": "t", "line": 0 }
  ],
  "reviews": [
    { "line": 1, "message": "第 2 行尾部的点形需要核对。" }
  ],
  "retake": "请从纸张侧面补光后重拍。"
}
```

- `text` 为必填字符串，保留模型原始拼写、空格、问号和换行。原始输出可直接用于课程评测，用户修订只存在于当前网页会话。
- `boxes`、`reviews` 和 `retake` 可省略。框的左上角和宽高以浏览器显示的原图为坐标，分别除以原图宽、高得到 0 到 1 的比例。若后端旋转、裁剪或缩放图像，请把检测框换算回浏览器按 EXIF 方向显示的原图。
- `line` 从 0 开始，与 `text` 的行序对应。VLM 可只返回文本及疑难提示，页面会禁用字符框开关。没有读出文字时可返回空字符串和 `retake`。
- 接通模型后，两张内置示例也会送到 API。请求超过 60 秒会提示重试，切换照片和模型时会取消旧请求。

请求、响应校验和模型标识集中在 [src/recognition.ts](src/recognition.ts)。

## 构建与展示

```bash
npm run build
npm run preview
```

`dist/` 是可部署的静态产物。部署到站点子路径时可用 `npm run build -- --base=/子路径/`。将该目录部署到 HTTPS 静态站点后，可把实际网址写入技术报告。
