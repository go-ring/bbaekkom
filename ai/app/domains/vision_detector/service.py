import base64
import io
import logging
import time
from dataclasses import dataclass
from threading import Lock
from typing import Any

import numpy as np
from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.core.exceptions import VisionModelException, VisionValidationException
from app.domains.vision_detector.schemas import (
    BoundingBox,
    CandidateImage,
    ObjectCandidate,
    ObjectCandidateExtractionData,
    ObjectCandidateExtractionResponse,
)

logger = logging.getLogger(__name__)

SUPPORTED_IMAGE_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}

_sam_model: Any | None = None
_sam_model_lock = Lock()
_sam_inference_lock = Lock()
_MAX_CENTER_PROBE_POINTS = 12
_MAX_CENTER_PROMPTS = 8
_CENTER_POINT_OFFSETS = (
    (0.0, 0.0),
    (-0.12, 0.0),
    (0.12, 0.0),
    (0.0, -0.12),
    (0.0, 0.12),
    (-0.12, -0.12),
    (0.12, -0.12),
    (-0.12, 0.12),
    (0.12, 0.12),
)


@dataclass(frozen=True)
class _SamPrompt:
    point: tuple[float, float] | None = None
    box: tuple[float, float, float, float] | None = None


async def extract_object_candidates(file: UploadFile) -> ObjectCandidateExtractionResponse:
    image_bytes = await _read_upload_image(file)
    image = _load_image(image_bytes)
    original_width, original_height = image.size
    resized_image = _resize_image(image, settings.vision_detector_image_size)

    candidates = await run_in_threadpool(
        _detect_and_build_candidates,
        resized_image,
        original_width,
        original_height,
    )

    return ObjectCandidateExtractionResponse(
        status=200,
        message="SAM object candidate extraction succeeded",
        data=ObjectCandidateExtractionData(
            imageWidth=resized_image.width,
            imageHeight=resized_image.height,
            originalImageWidth=original_width,
            originalImageHeight=original_height,
            model=settings.vision_detector_sam_model,
            candidates=candidates,
        ),
    )


async def _read_upload_image(file: UploadFile) -> bytes:
    if file is None:
        raise VisionValidationException(message="이미지 파일은 필수입니다.")

    content_type = _normalize_content_type(file.content_type)
    if content_type not in SUPPORTED_IMAGE_TYPES:
        raise VisionValidationException(
            message="지원하지 않는 이미지 형식입니다.",
            data={
                "contentType": file.content_type,
                "supportedContentTypes": sorted(SUPPORTED_IMAGE_TYPES),
            },
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise VisionValidationException(message="이미지 파일이 비어 있습니다.")

    if len(image_bytes) > settings.vision_detector_max_image_bytes:
        raise VisionValidationException(
            message="이미지 파일 크기가 허용 범위를 초과했습니다.",
            data={
                "maxBytes": settings.vision_detector_max_image_bytes,
                "actualBytes": len(image_bytes),
            },
        )

    return image_bytes


def _load_image(image_bytes: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(image_bytes))
        image = ImageOps.exif_transpose(image)
        return image.convert("RGB")
    except UnidentifiedImageError as exc:
        raise VisionValidationException(message="이미지 파일을 해석할 수 없습니다.") from exc


def _resize_image(image: Image.Image, max_size: int) -> Image.Image:
    if max(image.size) <= max_size:
        return image

    resized = image.copy()
    resized.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    return resized


def _detect_and_build_candidates(
    image: Image.Image,
    original_width: int,
    original_height: int,
) -> list[ObjectCandidate]:
    with _sam_inference_lock:
        target_box = _find_center_salient_box(image)
        candidates: list[ObjectCandidate] = []
        for prompt in _build_center_prompts(image, target_box):
            detections = _predict_candidates(image, prompt)
            candidates.extend(_build_candidates(image, detections, original_width, original_height))

        selected = _select_centered_candidates(candidates, image.width, image.height, target_box)
        if selected:
            return selected
        if target_box is not None:
            return [_build_saliency_box_candidate(image, target_box, original_width, original_height)]
        return []


def _predict_candidates(image: Image.Image, prompt: _SamPrompt):
    model = _get_sam_model()
    predict_kwargs: dict[str, Any] = {
        "source": np.array(image),
        "verbose": False,
    }
    if prompt.point is not None:
        predict_kwargs["points"] = [[prompt.point[0], prompt.point[1]]]
        predict_kwargs["labels"] = [1]
    if prompt.box is not None:
        predict_kwargs["bboxes"] = [prompt.box[0], prompt.box[1], prompt.box[2], prompt.box[3]]
    if settings.vision_detector_device:
        predict_kwargs["device"] = settings.vision_detector_device

    try:
        results = model.predict(**predict_kwargs)
    except Exception as exc:
        logger.exception("SAM inference failed.")
        raise VisionModelException(
            message="SAM object candidate extraction failed.",
            data={"model": settings.vision_detector_sam_model},
        ) from exc

    if not results:
        return None
    return results[0]


def _get_sam_model():
    global _sam_model

    if _sam_model is not None:
        return _sam_model

    with _sam_model_lock:
        if _sam_model is not None:
            return _sam_model

        try:
            from ultralytics import SAM

            started_at = time.perf_counter()
            device = settings.vision_detector_device or "auto"
            logger.info(
                "객체 후보 탐지 SAM 모델 로드를 시작합니다. 모델=%s 장치=%s",
                settings.vision_detector_sam_model,
                device,
            )
            _sam_model = SAM(settings.vision_detector_sam_model)
            logger.info(
                "객체 후보 탐지 SAM 모델 로드 완료. 모델=%s 장치=%s 소요시간Ms=%s",
                settings.vision_detector_sam_model,
                device,
                int((time.perf_counter() - started_at) * 1000),
            )
            return _sam_model
        except Exception as exc:
            logger.exception("SAM model loading failed.")
            raise VisionModelException(
                message="SAM model could not be loaded.",
                data={"model": settings.vision_detector_sam_model},
            ) from exc


def _build_center_prompts(
    image: Image.Image,
    salient_box: tuple[float, float, float, float] | None = None,
) -> list[_SamPrompt]:
    salient_points = _find_center_salient_points(image)
    prompts: list[_SamPrompt] = []

    if salient_box is not None:
        prompts.append(_SamPrompt(point=_box_center(salient_box), box=salient_box))
        prompts.extend(_SamPrompt(point=point, box=salient_box) for point in salient_points[:4])
        prompts.append(_SamPrompt(box=salient_box))

    prompts.extend(_SamPrompt(point=point) for point in _build_center_probe_points(image))
    return _deduplicate_prompts(prompts)[:_MAX_CENTER_PROMPTS]


def _build_center_probe_points(image: Image.Image) -> list[tuple[float, float]]:
    image_width, image_height = image.size
    center_x = image_width / 2
    center_y = image_height / 2
    radius = min(image_width, image_height)
    points: list[tuple[float, float]] = [(center_x, center_y)]
    points.extend(_find_center_salient_points(image))

    for offset_x, offset_y in _CENTER_POINT_OFFSETS:
        if offset_x == 0.0 and offset_y == 0.0:
            continue
        points.append((
            _clamp_float(center_x + (radius * offset_x), 0.0, image_width - 1.0),
            _clamp_float(center_y + (radius * offset_y), 0.0, image_height - 1.0),
        ))

    return _deduplicate_points(points, min_distance=max(8.0, radius * 0.05))[:_MAX_CENTER_PROBE_POINTS]


def _find_center_salient_box(image: Image.Image) -> tuple[float, float, float, float] | None:
    image_width, image_height = image.size
    left, top, right, bottom = _center_search_bounds(image_width, image_height)
    weighted_saliency = _calculate_center_weighted_saliency(image, left, top, right, bottom)
    if weighted_saliency is None:
        return None

    threshold = max(18.0, float(np.percentile(weighted_saliency, 94.0)))
    ys, xs = np.where(weighted_saliency >= threshold)
    if len(xs) == 0 or len(ys) == 0:
        return None

    box_left = float(left + int(xs.min()))
    box_top = float(top + int(ys.min()))
    box_right = float(left + int(xs.max()) + 1)
    box_bottom = float(top + int(ys.max()) + 1)
    return _expand_box(
        (box_left, box_top, box_right, box_bottom),
        image_width=image_width,
        image_height=image_height,
        scale_x=1.12,
        scale_y=1.35,
    )


def _find_center_salient_points(image: Image.Image) -> list[tuple[float, float]]:
    image_width, image_height = image.size
    left, top, right, bottom = _center_search_bounds(image_width, image_height)
    weighted_saliency = _calculate_center_weighted_saliency(image, left, top, right, bottom)
    if weighted_saliency is None:
        return []

    region_height, region_width = weighted_saliency.shape
    y_indices, x_indices = np.indices((region_height, region_width))
    full_x = x_indices + left
    full_y = y_indices + top

    threshold = max(18.0, float(np.percentile(weighted_saliency, 97.0)))
    candidate_indices = np.argwhere(weighted_saliency >= threshold)
    if len(candidate_indices) == 0:
        return []

    scored_points: list[tuple[float, float, float]] = []
    for y, x in candidate_indices:
        scored_points.append((
            float(full_x[y, x]),
            float(full_y[y, x]),
            float(weighted_saliency[y, x]),
        ))

    scored_points.sort(key=lambda item: item[2], reverse=True)
    selected: list[tuple[float, float]] = []
    min_distance = max(12.0, min(image_width, image_height) * 0.07)
    for x, y, _ in scored_points:
        if any(np.hypot(x - px, y - py) < min_distance for px, py in selected):
            continue
        selected.append((x, y))
        if len(selected) >= 8:
            break

    return selected


def _center_search_bounds(image_width: int, image_height: int) -> tuple[int, int, int, int]:
    return (
        int(round(image_width * 0.15)),
        int(round(image_height * 0.20)),
        int(round(image_width * 0.85)),
        int(round(image_height * 0.82)),
    )


def _calculate_center_weighted_saliency(
    image: Image.Image,
    left: int,
    top: int,
    right: int,
    bottom: int,
) -> np.ndarray | None:
    image_width, image_height = image.size
    center_x = image_width / 2
    center_y = image_height / 2
    region = np.asarray(image.crop((left, top, right, bottom)), dtype=np.float32)
    if region.size == 0:
        return None

    gray = region.mean(axis=2)
    saturation = region.max(axis=2) - region.min(axis=2)
    background_gray = float(np.median(gray))
    contrast = np.abs(gray - background_gray)
    saliency = contrast + (saturation * 0.5)

    region_height, region_width = gray.shape
    y_indices, x_indices = np.indices((region_height, region_width))
    full_x = x_indices + left
    full_y = y_indices + top
    distance = np.hypot(full_x - center_x, full_y - center_y)
    max_distance = np.hypot(image_width / 2, image_height / 2)
    center_weight = 1.0 - np.clip(distance / max(max_distance, 1.0), 0.0, 1.0)
    return saliency * (0.65 + (center_weight * 0.35))


def _build_candidates(
    image: Image.Image,
    result,
    original_width: int,
    original_height: int,
) -> list[ObjectCandidate]:
    if result is None or result.boxes is None or result.masks is None:
        return []

    boxes = result.boxes
    masks = result.masks
    if len(boxes) == 0 or masks.data is None:
        return []

    max_candidates = max(1, settings.vision_detector_max_candidates)
    ordered_indices = _sort_detection_indices(boxes, image.width, image.height)[:max_candidates]

    candidates: list[ObjectCandidate] = []
    for index in ordered_indices:
        confidence = _extract_confidence(boxes, index)
        object_name = _extract_object_name(result, boxes, index)
        bounding_box = _extract_bounding_box(boxes.xyxy[index], image.width, image.height)
        mask = _extract_mask(masks.data[index], image.size)

        candidates.append(
            ObjectCandidate(
                objectName=object_name,
                confidence=round(confidence, 4),
                boundingBox=bounding_box,
                originalBoundingBox=_scale_bounding_box(
                    bounding_box,
                    source_width=image.width,
                    source_height=image.height,
                    target_width=original_width,
                    target_height=original_height,
                ),
                cutoutImage=_create_cutout_image(image, bounding_box),
                maskImage=_create_mask_image(mask)
                if settings.vision_detector_include_mask_image
                else None,
            )
        )

    return candidates


def _sort_detection_indices(boxes, image_width: int, image_height: int) -> list[int]:
    confidences = _extract_confidences(boxes)
    xyxy_boxes = boxes.xyxy.detach().cpu().numpy()
    image_area = image_width * image_height

    scores = []
    for index, box in enumerate(xyxy_boxes):
        x1, y1, x2, y2 = box.tolist()
        center_score = _calculate_center_score(
            x1=x1,
            y1=y1,
            x2=x2,
            y2=y2,
            image_width=image_width,
            image_height=image_height,
        )
        size_score = _calculate_size_score(
            x1=x1,
            y1=y1,
            x2=x2,
            y2=y2,
            image_area=image_area,
        )
        score = (center_score * 0.5) + (float(confidences[index]) * 0.4) + (size_score * 0.1)
        scores.append((index, score))

    return [index for index, _ in sorted(scores, key=lambda item: item[1], reverse=True)]


def _select_centered_candidates(
    candidates: list[ObjectCandidate],
    image_width: int,
    image_height: int,
    target_box: tuple[float, float, float, float] | None,
) -> list[ObjectCandidate]:
    if not candidates:
        return []

    unique_candidates = _filter_sam_candidates(
        _deduplicate_candidates(candidates),
        image_width,
        image_height,
        target_box,
    )
    if not unique_candidates:
        return []

    max_candidates = max(1, settings.vision_detector_max_candidates)
    return sorted(
        unique_candidates,
        key=lambda candidate: _score_center_candidate(candidate, image_width, image_height, target_box),
        reverse=True,
    )[:max_candidates]


def _filter_sam_candidates(
    candidates: list[ObjectCandidate],
    image_width: int,
    image_height: int,
    target_box: tuple[float, float, float, float] | None,
) -> list[ObjectCandidate]:
    image_area = max(1, image_width * image_height)
    filtered: list[ObjectCandidate] = []

    for candidate in candidates:
        box = candidate.bounding_box
        area_ratio = (box.width * box.height) / image_area
        if area_ratio > 0.55:
            continue
        if target_box is not None and _target_box_coverage(box, target_box) < 0.2:
            continue
        filtered.append(candidate)

    return filtered


def _score_center_candidate(
    candidate: ObjectCandidate,
    image_width: int,
    image_height: int,
    target_box: tuple[float, float, float, float] | None,
) -> float:
    box = candidate.bounding_box
    center_x = image_width / 2
    center_y = image_height / 2
    object_center_x = box.x + (box.width / 2)
    object_center_y = box.y + (box.height / 2)
    max_distance = np.hypot(center_x, center_y)
    distance = np.hypot(object_center_x - center_x, object_center_y - center_y)
    center_score = 1.0 if max_distance == 0 else max(0.0, 1.0 - (distance / max_distance))
    contains_center_bonus = 0.2 if _box_contains_point(box, center_x, center_y) else 0.0
    area_ratio = (box.width * box.height) / max(1, image_width * image_height)
    size_score = min(1.0, area_ratio)
    target_score = _target_box_coverage(box, target_box) if target_box is not None else 0.0

    return (
        (center_score * 0.35)
        + (target_score * 0.35)
        + (candidate.confidence * 0.2)
        + (size_score * 0.1)
        + contains_center_bonus
    )


def _build_saliency_box_candidate(
    image: Image.Image,
    box: tuple[float, float, float, float],
    original_width: int,
    original_height: int,
) -> ObjectCandidate:
    bounding_box = _tuple_to_bounding_box(box, image.width, image.height)
    return ObjectCandidate(
        objectName="object",
        confidence=0.5,
        boundingBox=bounding_box,
        originalBoundingBox=_scale_bounding_box(
            bounding_box,
            source_width=image.width,
            source_height=image.height,
            target_width=original_width,
            target_height=original_height,
        ),
        cutoutImage=_create_cutout_image(image, bounding_box),
        maskImage=None,
    )


def _deduplicate_candidates(candidates: list[ObjectCandidate]) -> list[ObjectCandidate]:
    deduplicated: list[ObjectCandidate] = []
    for candidate in candidates:
        if any(_calculate_iou(candidate.bounding_box, existing.bounding_box) >= 0.9 for existing in deduplicated):
            continue
        deduplicated.append(candidate)
    return deduplicated


def _extract_confidences(boxes) -> np.ndarray:
    if getattr(boxes, "conf", None) is None:
        return np.ones(len(boxes), dtype=np.float32)
    return boxes.conf.detach().cpu().numpy()


def _extract_confidence(boxes, index: int) -> float:
    if getattr(boxes, "conf", None) is None:
        return 1.0
    return float(max(0.0, min(1.0, boxes.conf[index].item())))


def _extract_object_name(result, boxes, index: int) -> str:
    if getattr(boxes, "cls", None) is None:
        return "object"

    class_id = int(boxes.cls[index].item())
    names = getattr(result, "names", None)
    if isinstance(names, dict):
        object_name = str(names.get(class_id, class_id))
        return "object" if object_name.isdigit() else object_name
    return "object"


def _extract_bounding_box(box, image_width: int, image_height: int) -> BoundingBox:
    x1, y1, x2, y2 = box.detach().cpu().numpy().tolist()
    left = _clamp_int(round(x1), 0, image_width - 1)
    top = _clamp_int(round(y1), 0, image_height - 1)
    right = _clamp_int(round(x2), left + 1, image_width)
    bottom = _clamp_int(round(y2), top + 1, image_height)

    return BoundingBox(
        x=left,
        y=top,
        width=right - left,
        height=bottom - top,
    )


def _scale_bounding_box(
    bounding_box: BoundingBox,
    source_width: int,
    source_height: int,
    target_width: int,
    target_height: int,
) -> BoundingBox:
    scale_x = target_width / source_width if source_width > 0 else 1
    scale_y = target_height / source_height if source_height > 0 else 1

    left = _clamp_int(round(bounding_box.x * scale_x), 0, target_width - 1)
    top = _clamp_int(round(bounding_box.y * scale_y), 0, target_height - 1)
    right = _clamp_int(round((bounding_box.x + bounding_box.width) * scale_x), left + 1, target_width)
    bottom = _clamp_int(round((bounding_box.y + bounding_box.height) * scale_y), top + 1, target_height)

    return BoundingBox(
        x=left,
        y=top,
        width=right - left,
        height=bottom - top,
    )


def _extract_mask(mask_tensor, image_size: tuple[int, int]) -> Image.Image:
    mask_array = mask_tensor.detach().cpu().numpy()
    mask_array = (mask_array > 0.5).astype(np.uint8) * 255
    mask = Image.fromarray(mask_array, mode="L")
    if mask.size != image_size:
        mask = mask.resize(image_size, Image.Resampling.NEAREST)
    return mask


def _create_cutout_image(
    image: Image.Image,
    bounding_box: BoundingBox,
) -> CandidateImage:
    cropped = image.crop((
        bounding_box.x,
        bounding_box.y,
        bounding_box.x + bounding_box.width,
        bounding_box.y + bounding_box.height,
    ))
    return _encode_png(cropped)


def _create_mask_image(mask: Image.Image) -> CandidateImage:
    return _encode_png(mask)


def _encode_png(image: Image.Image) -> CandidateImage:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode("utf-8")
    return CandidateImage(
        contentType="image/png",
        encoding="base64",
        base64=encoded,
    )


def _expand_box(
    box: tuple[float, float, float, float],
    image_width: int,
    image_height: int,
    scale_x: float,
    scale_y: float,
) -> tuple[float, float, float, float]:
    left, top, right, bottom = box
    center_x = (left + right) / 2
    center_y = (top + bottom) / 2
    width = max(2.0, (right - left) * scale_x)
    height = max(2.0, (bottom - top) * scale_y)
    return (
        _clamp_float(center_x - (width / 2), 0.0, image_width - 1.0),
        _clamp_float(center_y - (height / 2), 0.0, image_height - 1.0),
        _clamp_float(center_x + (width / 2), 1.0, float(image_width)),
        _clamp_float(center_y + (height / 2), 1.0, float(image_height)),
    )


def _tuple_to_bounding_box(
    box: tuple[float, float, float, float],
    image_width: int,
    image_height: int,
) -> BoundingBox:
    left = int(round(_clamp_float(box[0], 0.0, image_width - 1.0)))
    top = int(round(_clamp_float(box[1], 0.0, image_height - 1.0)))
    right = int(round(_clamp_float(box[2], left + 1.0, float(image_width))))
    bottom = int(round(_clamp_float(box[3], top + 1.0, float(image_height))))
    return BoundingBox(x=left, y=top, width=right - left, height=bottom - top)


def _deduplicate_prompts(prompts: list[_SamPrompt]) -> list[_SamPrompt]:
    deduplicated: list[_SamPrompt] = []
    for prompt in prompts:
        if any(_same_prompt(prompt, existing) for existing in deduplicated):
            continue
        deduplicated.append(prompt)
    return deduplicated


def _same_prompt(first: _SamPrompt, second: _SamPrompt) -> bool:
    if (first.point is None) != (second.point is None):
        return False
    if (first.box is None) != (second.box is None):
        return False
    if first.point is not None and second.point is not None:
        if np.hypot(first.point[0] - second.point[0], first.point[1] - second.point[1]) >= 8.0:
            return False
    if first.box is not None and second.box is not None:
        if any(abs(a - b) >= 8.0 for a, b in zip(first.box, second.box)):
            return False
    return True


def _deduplicate_points(
    points: list[tuple[float, float]],
    min_distance: float,
) -> list[tuple[float, float]]:
    deduplicated: list[tuple[float, float]] = []
    for x, y in points:
        if any(np.hypot(x - px, y - py) < min_distance for px, py in deduplicated):
            continue
        deduplicated.append((x, y))
    return deduplicated


def _box_center(box: tuple[float, float, float, float]) -> tuple[float, float]:
    return ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)


def _box_contains_point(box, x: float, y: float) -> bool:
    return box.x <= x <= box.x + box.width and box.y <= y <= box.y + box.height


def _calculate_iou(first, second) -> float:
    left = max(first.x, second.x)
    top = max(first.y, second.y)
    right = min(first.x + first.width, second.x + second.width)
    bottom = min(first.y + first.height, second.y + second.height)
    intersection = max(0, right - left) * max(0, bottom - top)
    if intersection == 0:
        return 0.0

    first_area = first.width * first.height
    second_area = second.width * second.height
    return intersection / max(1, first_area + second_area - intersection)


def _target_box_coverage(first, second: tuple[float, float, float, float]) -> float:
    left = max(float(first.x), second[0])
    top = max(float(first.y), second[1])
    right = min(float(first.x + first.width), second[2])
    bottom = min(float(first.y + first.height), second[3])
    intersection = max(0.0, right - left) * max(0.0, bottom - top)
    target_area = max(0.0, second[2] - second[0]) * max(0.0, second[3] - second[1])
    if target_area == 0:
        return 0.0
    return intersection / target_area


def _calculate_center_score(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    image_width: int,
    image_height: int,
) -> float:
    object_center_x = (x1 + x2) / 2
    object_center_y = (y1 + y2) / 2
    image_center_x = image_width / 2
    image_center_y = image_height / 2

    distance = np.hypot(object_center_x - image_center_x, object_center_y - image_center_y)
    max_distance = np.hypot(image_center_x, image_center_y)
    if max_distance == 0:
        return 0.0

    return float(max(0.0, 1.0 - (distance / max_distance)))


def _calculate_size_score(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    image_area: int,
) -> float:
    if image_area <= 0:
        return 0.0

    object_area = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    return float(min(1.0, object_area / image_area))


def _clamp_int(value: int, minimum: int, maximum: int) -> int:
    return max(minimum, min(value, maximum))


def _clamp_float(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(value, maximum))


def _normalize_content_type(content_type: str | None) -> str:
    if not content_type:
        return ""
    return content_type.split(";", 1)[0].strip().lower()
