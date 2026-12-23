# BrailleVision

BrailleVision 是《深度学习基础与应用》的网页原型，用于把正面、单栏的非缩写英文盲文纸页转写成普通文本，并对照照片核查。前端使用 TypeScript、React 和 Vite。

## Windows 本地运行

在 BrailleVision 目录双击 `start.cmd`，打开 [本地工作台](http://127.0.0.1:8000/)。首次运行会在项目内准备 Python 3.12、Node.js 22、前后端依赖、前端构建产物和 Qwen3.5-2B。首次联网下载需要数 GB，完成后可离线运行。已有环境直接启动，无需激活环境或修改系统 PATH。关闭运行窗口或按 Ctrl+C 停止服务。

如果服务已在后台运行，直接打开网页即可。需要释放模型显存时，在项目目录运行 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\stop.ps1` 关闭后台服务。

也可单独安装或更新依赖。在 PowerShell 中执行以下命令，按需在第一条命令末尾加 `-Cpu` 使用 CPU 版 PyTorch，或加 `-SkipQwen` 跳过基座模型下载。默认检测到 nvidia-smi 时使用 CUDA 12.8 版。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
.\.venv\Scripts\python.exe -m unittest -v backend.test_api
.\start.cmd
```

### 模型文件

| 模型 | 默认位置（相对 BrailleVision） | 自定义路径的环境变量 |
| --- | --- | --- |
| YOLOv8s | `../BrailleVision_YOLO_Code_Results/BrailleVision_YOLO/models/YOLOv8s/best_B.pt` | `BRAILLE_YOLO` |
| Qwen 零样本 | `models/Qwen3.5-2B/`，由脚本从 ModelScope 下载并核验 SHA-256 | `BRAILLE_QWEN` |
| Qwen LoRA | `models/lora/`，需包含 `adapter_config.json` 和 `adapter_model.safetensors` | `BRAILLE_LORA` |

在启动前设置相应的 PowerShell 环境变量，例如 `$env:BRAILLE_YOLO = 'D:\weights\best_B.pt'`。仅加载可信的本地权重。原始 YOLO 项目及许可见相邻结果目录中的 README 和 scripts/LICENSE。随附 VLM 实验材料记录的是 Qwen2.5-VL-7B，没有可供 Qwen3.5-2B 加载的适配器。缺少权重时对应路由返回 503。零样本模型可能生成与凸点无关的句子，建议优先使用 YOLO 并人工核对。

### 网页与开发模式

默认使用模型接口，清晰页和阴影页两张合成图片也会真实推理。需要前端演示模式时，在 `.env.local` 中写入 `VITE_RECOGNITION_URL=`，然后重启 Vite 或重新构建。演示模式下示例转写来自固定样本，自己的照片只能预览。

开发时保持后端运行，在另一个 PowerShell 窗口设置 `$env:Path = "$PWD\.runtime\node-v22.16.0-win-x64;$env:Path"`，执行 `npm.cmd run dev`。开发服务和 preview 都会把 `/api` 代理到本机 8000 端口。

YOLO 结果可开启「字符框」，也可以点选某一行以定位原图。VLM 结果可带逐行疑难标记。修订在当前结果中保留。可在原始转写与修订文本之间切换，复制当前显示的文本。切换照片、模型或重新识读会载入新结果。

## 接入推理服务

默认地址为 `POST /api/recognize`。可用 `.env.local` 覆盖 `VITE_RECOGNITION_URL`，重新构建后生效。相机权限需要本机回环地址或 HTTPS。服务仅监听本机，未开启跨域访问。上传图片仅用于本次本地处理，不保存照片或转写记录。`GET /api/health` 报告模型文件是否就绪，首次请求才加载模型。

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
- 附加字段包括 `model`、`elapsedMs` 和 `lines`（含 `line`、`text`）。YOLO 在整页、每行和每个框上提供 `confidence`，行和整页取检测框均值，不代表转写正确率。框分数低于 0.6 时标为 `needsReview`，原图以橙色虚线标出。VLM 不生成框或置信度。
- YOLO 使用项目的双边滤波、测试时增强和 0.35 置信度阈值。网页推理尺寸调为 800，最多 1200 框，根据行内相邻字符中心间距的中位数恢复词间空格，结果可能与原始离线评测不同。
- 空结果返回空文本和重拍提示。文件过大返回 413，无法解码、超过 5000 万像素、动图或未知模型返回 422，模型未就绪、繁忙或生成被截断返回 503。错误响应的 `detail` 给出原因。

请求、响应校验和模型标识集中在 [src/recognition.ts](src/recognition.ts)。

## 构建与展示

```bash
npm run build
npm run preview
```

启动脚本通过 Waitress 同域托管 `dist/` 和 Flask API。修改前端后重新执行 `npm.cmd run build` 并刷新页面即可。需要 HTTPS 时可让反向代理将整个站点转发到 `http://127.0.0.1:8000`，也可让代理直接提供 `dist/`，仅转发 `/api/` 并保留原路径。请求体上限应容纳 15 MiB 图片及表单开销，代理读超时建议至少 60 秒。对外开放前应配置访问控制和限流。
