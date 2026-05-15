import logging
import time
from dataclasses import dataclass
from pathlib import Path
from threading import Lock

import numpy as np
from PIL import Image, ImageFilter

from app.core.config import settings
from app.core.exceptions import LLMException

logger = logging.getLogger(__name__)

_model_lock = Lock()
_inference_lock = Lock()
_birefnet_model = None


@dataclass(frozen=True)
class BackgroundRemovalResult:
    file_path: str
    file_name: str
    file_size_bytes: int


def remove_background_with_birefnet(
    source_path: str | Path,
    output_path: str | Path,
) -> BackgroundRemovalResult:
    source = Path(source_path)
    if not source.exists():
        raise LLMException(
            message="Background removal source image was not found.",
            data={"image_path": str(source)},
        )

    output = Path(output_path)
    output.parent.mkdir(parents=True, exist_ok=True)

    logger.info("BiRefNet background removal started. source=%s output=%s", source, output)
    image = Image.open(source).convert("RGB")
    mask = _predict_foreground_mask(image)
    rgba = _compose_transparent_image(image, mask)
    rgba = _fit_foreground_to_square_canvas(rgba, canvas_size=1024, padding_ratio=0.12)
    rgba.save(output, format="PNG")

    _validate_transparent_image(output)
    logger.info(
        "BiRefNet background removal finished. output=%s sizeBytes=%s",
        output,
        output.stat().st_size,
    )
    return BackgroundRemovalResult(
        file_path=str(output),
        file_name=output.name,
        file_size_bytes=output.stat().st_size,
    )


def _predict_foreground_mask(image: Image.Image) -> Image.Image:
    import torch
    from torchvision import transforms

    model, device = _load_birefnet()
    image_size = (settings.vision_generator_birefnet_image_size,) * 2
    transform_image = transforms.Compose(
        [
            transforms.Resize(image_size),
            transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ]
    )

    input_tensor = transform_image(image).unsqueeze(0).to(device)
    if device.type == "cuda":
        input_tensor = input_tensor.half()

    with _inference_lock:
        with torch.no_grad():
            prediction = model(input_tensor)[-1].sigmoid().detach().cpu()

    mask_array = prediction[0].squeeze().float().numpy()
    mask_array = np.clip(mask_array * 255, 0, 255).astype(np.uint8)
    mask = Image.fromarray(mask_array, mode="L").resize(image.size, Image.Resampling.LANCZOS)
    return _postprocess_mask(mask)


def _load_birefnet():
    global _birefnet_model

    if _birefnet_model is not None:
        return _birefnet_model

    import torch
    from transformers import AutoModelForImageSegmentation

    with _model_lock:
        if _birefnet_model is not None:
            return _birefnet_model

        started_at = time.perf_counter()
        device_name = settings.vision_generator_birefnet_device.strip()
        if not device_name:
            device_name = "cuda" if torch.cuda.is_available() else "cpu"
        device = torch.device(device_name)

        logger.info(
            "BiRefNet 배경 제거 모델 로드를 시작합니다. 모델=%s 장치=%s",
            settings.vision_generator_birefnet_model,
            device,
        )
        model = AutoModelForImageSegmentation.from_pretrained(
            settings.vision_generator_birefnet_model,
            trust_remote_code=True,
        )
        model.to(device)
        model.eval()
        if device.type == "cuda":
            model.half()
        logger.info(
            "BiRefNet 배경 제거 모델 로드 완료. 모델=%s 장치=%s 소요시간Ms=%s",
            settings.vision_generator_birefnet_model,
            device,
            int((time.perf_counter() - started_at) * 1000),
        )
        _birefnet_model = (model, device)
        return _birefnet_model


def _postprocess_mask(mask: Image.Image) -> Image.Image:
    alpha = np.array(mask.convert("L"))

    # Remove weak background residue while keeping antialiased edges.
    alpha = np.where(alpha < 16, 0, alpha).astype(np.uint8)
    alpha = _keep_largest_component(alpha)

    processed = Image.fromarray(alpha, mode="L")
    processed = processed.filter(ImageFilter.MinFilter(3))
    processed = processed.filter(ImageFilter.MaxFilter(3))
    processed = processed.filter(ImageFilter.GaussianBlur(radius=0.6))
    return processed


def _keep_largest_component(alpha: np.ndarray) -> np.ndarray:
    binary = (alpha > 0).astype(np.uint8)
    if not np.any(binary):
        return alpha

    try:
        import cv2

        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(binary, connectivity=8)
    except Exception:
        logger.warning("OpenCV connected component cleanup failed; keeping raw BiRefNet mask.", exc_info=True)
        return alpha

    if num_labels <= 1:
        return alpha

    largest_label = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    cleaned = np.where(labels == largest_label, alpha, 0).astype(np.uint8)
    return cleaned


def _compose_transparent_image(image: Image.Image, mask: Image.Image) -> Image.Image:
    rgba = image.convert("RGBA")
    rgba.putalpha(mask)

    array = np.array(rgba)
    alpha = array[:, :, 3]
    array[alpha == 0, :3] = 0
    return Image.fromarray(array, mode="RGBA")


def _fit_foreground_to_square_canvas(
    image: Image.Image,
    canvas_size: int,
    padding_ratio: float,
) -> Image.Image:
    rgba = image.convert("RGBA")
    alpha = np.array(rgba)[:, :, 3]
    ys, xs = np.where(alpha > 10)
    if len(xs) == 0 or len(ys) == 0:
        return rgba.resize((canvas_size, canvas_size), Image.Resampling.LANCZOS)

    left = int(xs.min())
    top = int(ys.min())
    right = int(xs.max()) + 1
    bottom = int(ys.max()) + 1
    foreground = rgba.crop((left, top, right, bottom))
    foreground_width, foreground_height = foreground.size

    available_size = max(1, int(round(canvas_size * (1 - padding_ratio * 2))))
    scale = min(
        available_size / max(1, foreground_width),
        available_size / max(1, foreground_height),
        1.0,
    )
    resized_size = (
        max(1, int(round(foreground_width * scale))),
        max(1, int(round(foreground_height * scale))),
    )
    if resized_size != foreground.size:
        foreground = foreground.resize(resized_size, Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    paste_x = (canvas_size - foreground.width) // 2
    paste_y = (canvas_size - foreground.height) // 2
    canvas.alpha_composite(foreground, (paste_x, paste_y))
    return canvas


def _validate_transparent_image(image_path: Path) -> None:
    with Image.open(image_path) as image:
        alpha = np.array(image.convert("RGBA"))[:, :, 3]

    foreground_ratio = float(np.mean(alpha > 10))
    if foreground_ratio < 0.02 or foreground_ratio > 0.95:
        raise LLMException(
            message="Background removal produced an invalid foreground mask.",
            data={
                "image_path": str(image_path),
                "foreground_ratio": foreground_ratio,
            },
        )
