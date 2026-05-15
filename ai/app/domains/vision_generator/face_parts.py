import json
import logging
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from threading import Lock
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from app.core.exceptions import LLMException


logger = logging.getLogger(__name__)
FACE_PART_NAMES = ("left_eye", "right_eye", "nose", "mouth")
SAM_MODEL_ID = "facebook/sam-vit-base"
GROUNDING_DINO_MODEL_ID = "IDEA-Research/grounding-dino-base"
GROUNDING_DINO_PROMPT = (
    "cartoon left eye. cartoon right eye. cartoon eye. "
    "cartoon smiling mouth. mouth."
)
ROLE_Z_INDEX = {
    "body": 10,
    "left_eye": 30,
    "right_eye": 30,
    "nose": 32,
    "mouth": 35,
}
EYE_MIN_WIDTH_RATIO = 0.028
EYE_MIN_HEIGHT_RATIO = 0.028
EYE_TARGET_DISTANCE_RATIO = 0.1
EYE_MIN_DISTANCE_RATIO = 0.055
EYE_MAX_VERTICAL_MISMATCH_RATIO = 0.08
MOUTH_MAX_WIDTH_RATIO = 0.32
MOUTH_MAX_HEIGHT_RATIO = 0.18
MOUTH_MAX_EYE_DISTANCE_RATIO = 1.4
MOUTH_MAX_EYE_HEIGHT_RATIO = 3.0
MOUTH_MIN_BELOW_EYE_HEIGHT_RATIO = 0.2
MOUTH_EYE_MAX_OVERLAP_RATIO = 0.05
_grounding_dino_lock = Lock()
_grounding_dino_model = None
_sam_lock = Lock()
_sam_model = None
_lama_lock = Lock()
_lama_model = None


@dataclass(frozen=True)
class BoundingBox:
    x: int
    y: int
    width: int
    height: int


@dataclass(frozen=True)
class FacePartPosition:
    x: int
    y: int
    x_percent: float
    y_percent: float
    bbox: BoundingBox


@dataclass(frozen=True)
class FacePartImage:
    file_path: str
    file_name: str
    file_size_bytes: int


@dataclass(frozen=True)
class ExtractedFaceAssets:
    face_position: dict[str, FacePartPosition]
    face_parts: dict[str, FacePartImage]
    inpainted_image: FacePartImage
    metadata_path: str
    animation_manifest_path: str


@dataclass(frozen=True)
class _Component:
    bbox: BoundingBox
    area: int
    center_x: float
    center_y: float


@dataclass(frozen=True)
class _GroundedDetection:
    label: str
    role: str
    score: float
    box: BoundingBox


def extract_face_assets(
    image_path: str | Path,
    output_root: str | Path,
) -> ExtractedFaceAssets:
    source_path = Path(image_path)
    if not source_path.exists():
        raise LLMException(
            message="얼굴 파츠를 추출할 생성 이미지 파일을 찾을 수 없습니다.",
            data={"image_path": str(source_path)},
        )

    # 생성된 원본 이미지를 GroundingDINO/SAM/LaMa 파이프라인으로 파츠화합니다.
    return _extract_face_assets_with_grounded_sam(source_path, output_root)


def _extract_face_assets_with_grounded_sam(
    source_path: Path,
    output_root: str | Path,
) -> ExtractedFaceAssets:
    source_rgba = Image.open(source_path).convert("RGBA")
    source_alpha = np.array(source_rgba)[:, :, 3]
    image = source_rgba.convert("RGB")
    rgb = np.array(image)
    height, width = rgb.shape[:2]

    # 1. GroundingDINO로 눈/코/입 후보 박스를 찾고, SAM으로 실제 마스크를 만듭니다.
    detections = _detect_grounded_face_parts(image)
    boxes = _select_grounded_face_boxes(detections, width, height)
    part_masks = _segment_grounded_boxes_with_sam(image, boxes)
    boxes = {name: _bbox_from_mask(mask) for name, mask in part_masks.items()}

    # 2. generated/face_parts/{원본파일명}/ 아래에 파츠와 메타데이터를 저장합니다.
    output_dir = Path(output_root) / "face_parts" / source_path.stem
    output_dir.mkdir(parents=True, exist_ok=True)

    face_positions = {
        name: _to_position(
            (
                boxes[name].x + boxes[name].width / 2,
                boxes[name].y + boxes[name].height / 2,
            ),
            box,
            width,
            height,
        )
        for name, box in boxes.items()
    }
    # `nose` is a runtime-synthesized animation asset, not a part requested
    # from the image model. Filling it from the eye/mouth palette keeps the
    # public face schema unchanged while avoiding fragile tiny-part detection.
    face_parts = {
        name: _save_masked_part_crop(
            image,
            part_masks[name],
            box,
            output_dir / f"{name}.png",
            replacement_color=_pick_nose_replacement_color(rgb, part_masks) if name == "nose" else None,
        )
        for name, box in boxes.items()
    }

    # 3. 눈/코/입이 제거된 몸통 이미지는 LaMa 인페인팅으로 생성합니다.
    inpainted_image = _save_inpainted_image(
        rgb=rgb,
        alpha=source_alpha,
        part_masks=part_masks,
        output_dir=output_dir,
        output_path=output_dir / "body_inpainted.png",
    )

    animation_manifest_path = output_dir / "animation_manifest.json"
    _save_animation_manifest(
        source_path=source_path,
        image_width=width,
        image_height=height,
        boxes=boxes,
        positions=face_positions,
        inpainted_image=inpainted_image,
        output_path=animation_manifest_path,
    )

    metadata_path = output_dir / "metadata.json"
    metadata = {
        "source_image": str(source_path),
        "extraction_method": "grounding_dino_sam_lama",
        "face_position": {
            name: _position_to_json(position)
            for name, position in face_positions.items()
        },
        "face_parts": {
            name: asdict(part_image) for name, part_image in face_parts.items()
        },
        "inpainted_image": asdict(inpainted_image),
        "animation_manifest_path": str(animation_manifest_path),
    }
    metadata_path.write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    return ExtractedFaceAssets(
        face_position=face_positions,
        face_parts=face_parts,
        inpainted_image=inpainted_image,
        metadata_path=str(metadata_path),
        animation_manifest_path=str(animation_manifest_path),
    )


def _detect_grounded_face_parts(image: Image.Image) -> list[_GroundedDetection]:
    model, processor, device = _load_grounding_dino()
    inputs = processor(images=image, text=GROUNDING_DINO_PROMPT, return_tensors="pt").to(device)

    import torch

    with torch.no_grad():
        outputs = model(**inputs)

    results = _post_process_grounded_detection(
        processor=processor,
        outputs=outputs,
        input_ids=inputs.input_ids,
        target_sizes=[image.size[::-1]],
        box_threshold=0.16,
        text_threshold=0.12,
    )

    raw_boxes = results.get("boxes", [])
    raw_labels = results.get("text_labels", results.get("labels", []))
    raw_scores = results.get("scores", [])
    if hasattr(raw_boxes, "detach"):
        raw_boxes = raw_boxes.detach().cpu().numpy()
    if hasattr(raw_scores, "detach"):
        raw_scores = raw_scores.detach().cpu().numpy()

    detections: list[_GroundedDetection] = []
    for raw_box, raw_label, raw_score in zip(raw_boxes, raw_labels, raw_scores):
        label = _safe_detection_label(raw_label)
        role = _infer_grounded_face_role(label)
        if role is None:
            continue
        x1, y1, x2, y2 = [int(round(float(value))) for value in raw_box]
        box = _clamp_box(
            BoundingBox(x=x1, y=y1, width=max(1, x2 - x1), height=max(1, y2 - y1)),
            image.width,
            image.height,
        )
        detections.append(
            _GroundedDetection(
                label=label,
                role=role,
                score=float(raw_score),
                box=box,
            )
        )

    if not detections:
        raise LLMException(
            message="GroundingDINO가 얼굴 파츠를 찾지 못했습니다.",
            data={"prompt": GROUNDING_DINO_PROMPT},
        )
    return detections


def _safe_detection_label(raw_label: Any) -> str:
    if isinstance(raw_label, (int, np.integer)):
        return str(raw_label)
    return str(raw_label).strip().lower().replace("_", " ")


def _infer_grounded_face_role(label: str) -> str | None:
    if "eye" in label:
        return "eye"
    if "mouth" in label or "lip" in label:
        return "mouth"
    return None



def _select_best_grounded_detection(
    detections: list[_GroundedDetection],
    role: str,
) -> _GroundedDetection | None:
    matches = [detection for detection in detections if detection.role == role]
    if not matches:
        return None
    return max(matches, key=lambda detection: detection.score)


def _select_grounded_eye_boxes(
    detections: list[_GroundedDetection],
    image_width: int,
    image_height: int,
) -> tuple[BoundingBox, BoundingBox]:
    if not detections:
        raise LLMException(message="GroundingDINO가 눈을 찾지 못했습니다.")

    pairs: list[tuple[_GroundedDetection, _GroundedDetection]] = []
    for index, left in enumerate(detections):
        for right in detections[index + 1 :]:
            ordered = tuple(sorted((left, right), key=lambda item: item.box.x + item.box.width / 2))
            dx = abs(
                (ordered[1].box.x + ordered[1].box.width / 2)
                - (ordered[0].box.x + ordered[0].box.width / 2)
            )
            dy = abs(
                (ordered[1].box.y + ordered[1].box.height / 2)
                - (ordered[0].box.y + ordered[0].box.height / 2)
            )
            if dx < image_width * 0.05 or dy > image_height * 0.18:
                continue
            width_ratio = max(ordered[0].box.width, ordered[1].box.width) / max(
                1,
                min(ordered[0].box.width, ordered[1].box.width),
            )
            height_ratio = max(ordered[0].box.height, ordered[1].box.height) / max(
                1,
                min(ordered[0].box.height, ordered[1].box.height),
            )
            if width_ratio > 1.8 or height_ratio > 1.8:
                continue
            if _box_overlap_ratio(ordered[0].box, ordered[1].box) > 0.35:
                continue
            pairs.append(ordered)

    if pairs:
        left, right = max(pairs, key=lambda pair: pair[0].score + pair[1].score)
        return _repair_eye_boxes_if_unstable(left.box, right.box, image_width, image_height)

    combined = detections[0].box
    half_width = max(1, combined.width // 2)
    eye_width = max(1, int(round(half_width * 0.9)))
    left_box = BoundingBox(
        x=combined.x,
        y=combined.y,
        width=eye_width,
        height=combined.height,
    )
    right_box = BoundingBox(
        x=combined.x + combined.width - eye_width,
        y=combined.y,
        width=eye_width,
        height=combined.height,
    )
    return (
        *_repair_eye_boxes_if_unstable(
            _clamp_box(left_box, image_width, image_height),
            _clamp_box(right_box, image_width, image_height),
            image_width,
            image_height,
        ),
    )


def _select_grounded_face_boxes(
    detections: list[_GroundedDetection],
    image_width: int,
    image_height: int,
) -> dict[str, BoundingBox]:
    # GroundingDINO is intentionally used only for generated parts.
    # The generation prompt leaves the center area empty, and the runtime
    # creates a synthetic nose from the detected eye geometry below.
    eyes = sorted(
        [detection for detection in detections if detection.role == "eye"],
        key=lambda detection: detection.score,
        reverse=True,
    )
    left_eye_box, right_eye_box = _select_grounded_eye_boxes(eyes, image_width, image_height)
    mouth = _select_best_grounded_detection(detections, "mouth")
    inferred_mouth_box = _infer_missing_face_part_box(
        "mouth",
        left_eye_box,
        right_eye_box,
        image_width,
        image_height,
    )
    mouth_box = mouth.box if mouth is not None else inferred_mouth_box

    if mouth is None:
        logger.warning(
            "GroundingDINO missed mouth; using inferred mouth box. detections=%s",
            [asdict(detection) for detection in detections],
        )
    elif not _is_plausible_mouth_box(
        mouth_box,
        left_eye_box,
        right_eye_box,
        image_width,
        image_height,
    ):
        logger.warning(
            "GroundingDINO mouth box looked unstable; using inferred mouth box. detected=%s inferred=%s",
            asdict(mouth),
            asdict(inferred_mouth_box),
        )
        mouth_box = inferred_mouth_box

    return {
        "left_eye": left_eye_box,
        "right_eye": right_eye_box,
        "mouth": mouth_box,
    }


def _infer_missing_face_part_box(
    part: str,
    left_eye: BoundingBox,
    right_eye: BoundingBox,
    image_width: int,
    image_height: int,
) -> BoundingBox:
    left_center_x = left_eye.x + left_eye.width / 2
    left_center_y = left_eye.y + left_eye.height / 2
    right_center_x = right_eye.x + right_eye.width / 2
    right_center_y = right_eye.y + right_eye.height / 2
    eye_distance = max(1.0, abs(right_center_x - left_center_x))
    eye_center_x = (left_center_x + right_center_x) / 2
    eye_center_y = (left_center_y + right_center_y) / 2
    average_eye_height = max(1.0, (left_eye.height + right_eye.height) / 2)

    if part == "nose":
        width = max(image_width * 0.035, eye_distance * 0.2)
        height = max(image_height * 0.025, average_eye_height * 0.5)
        center_x = eye_center_x
        center_y = eye_center_y + eye_distance * 0.28
    else:
        width = max(image_width * 0.08, eye_distance * 0.52)
        height = max(image_height * 0.035, average_eye_height * 0.65)
        center_x = eye_center_x
        center_y = eye_center_y + eye_distance * 0.62

    return _clamp_box(
        BoundingBox(
            x=int(round(center_x - width / 2)),
            y=int(round(center_y - height / 2)),
            width=max(1, int(round(width))),
            height=max(1, int(round(height))),
        ),
        image_width,
        image_height,
    )


def _repair_eye_boxes_if_unstable(
    left_eye: BoundingBox,
    right_eye: BoundingBox,
    image_width: int,
    image_height: int,
) -> tuple[BoundingBox, BoundingBox]:
    if _is_plausible_eye_pair(left_eye, right_eye, image_width, image_height):
        return left_eye, right_eye

    repaired = _infer_eye_pair_boxes(left_eye, right_eye, image_width, image_height)
    logger.warning(
        "Repaired unstable eye boxes with inferred geometry. left=%s right=%s repaired_left=%s repaired_right=%s",
        asdict(left_eye),
        asdict(right_eye),
        asdict(repaired[0]),
        asdict(repaired[1]),
    )
    return repaired


def _is_plausible_eye_pair(
    left_eye: BoundingBox,
    right_eye: BoundingBox,
    image_width: int,
    image_height: int,
) -> bool:
    left_center_x = left_eye.x + left_eye.width / 2
    right_center_x = right_eye.x + right_eye.width / 2
    left_center_y = left_eye.y + left_eye.height / 2
    right_center_y = right_eye.y + right_eye.height / 2
    average_eye_width = max(1.0, (left_eye.width + right_eye.width) / 2)
    average_eye_height = max(1.0, (left_eye.height + right_eye.height) / 2)
    center_distance = abs(right_center_x - left_center_x)
    vertical_mismatch = abs(right_center_y - left_center_y)

    if left_eye.width < image_width * EYE_MIN_WIDTH_RATIO:
        return False
    if right_eye.width < image_width * EYE_MIN_WIDTH_RATIO:
        return False
    if left_eye.height < image_height * EYE_MIN_HEIGHT_RATIO:
        return False
    if right_eye.height < image_height * EYE_MIN_HEIGHT_RATIO:
        return False
    if center_distance < max(image_width * EYE_MIN_DISTANCE_RATIO, average_eye_width * 2.2):
        return False
    if vertical_mismatch > max(image_height * EYE_MAX_VERTICAL_MISMATCH_RATIO, average_eye_height * 1.4):
        return False
    if _box_overlap_ratio(left_eye, right_eye) > 0:
        return False

    return True


def _infer_eye_pair_boxes(
    left_eye: BoundingBox,
    right_eye: BoundingBox,
    image_width: int,
    image_height: int,
) -> tuple[BoundingBox, BoundingBox]:
    left_center_x = left_eye.x + left_eye.width / 2
    right_center_x = right_eye.x + right_eye.width / 2
    center_x = (left_center_x + right_center_x) / 2
    center_y = (
        left_eye.y + left_eye.height / 2 + right_eye.y + right_eye.height / 2
    ) / 2
    eye_width = max(
        image_width * EYE_MIN_WIDTH_RATIO,
        (left_eye.width + right_eye.width) / 2,
    )
    eye_height = max(
        image_height * EYE_MIN_HEIGHT_RATIO,
        (left_eye.height + right_eye.height) / 2,
    )
    eye_distance = max(image_width * EYE_TARGET_DISTANCE_RATIO, eye_width * 2.6)

    repaired_left = BoundingBox(
        x=int(round(center_x - eye_distance / 2 - eye_width / 2)),
        y=int(round(center_y - eye_height / 2)),
        width=max(1, int(round(eye_width))),
        height=max(1, int(round(eye_height))),
    )
    repaired_right = BoundingBox(
        x=int(round(center_x + eye_distance / 2 - eye_width / 2)),
        y=int(round(center_y - eye_height / 2)),
        width=max(1, int(round(eye_width))),
        height=max(1, int(round(eye_height))),
    )
    return (
        _clamp_box(repaired_left, image_width, image_height),
        _clamp_box(repaired_right, image_width, image_height),
    )


def _is_plausible_mouth_box(
    mouth: BoundingBox,
    left_eye: BoundingBox,
    right_eye: BoundingBox,
    image_width: int,
    image_height: int,
) -> bool:
    left_center_x = left_eye.x + left_eye.width / 2
    right_center_x = right_eye.x + right_eye.width / 2
    eye_distance = max(1.0, abs(right_center_x - left_center_x))
    average_eye_height = max(1.0, (left_eye.height + right_eye.height) / 2)
    eye_center_y = (
        left_eye.y + left_eye.height / 2 + right_eye.y + right_eye.height / 2
    ) / 2
    mouth_center_y = mouth.y + mouth.height / 2

    max_width = max(
        image_width * MOUTH_MAX_WIDTH_RATIO,
        eye_distance * MOUTH_MAX_EYE_DISTANCE_RATIO,
    )
    max_height = max(
        image_height * MOUTH_MAX_HEIGHT_RATIO,
        average_eye_height * MOUTH_MAX_EYE_HEIGHT_RATIO,
    )
    min_center_y = eye_center_y + average_eye_height * MOUTH_MIN_BELOW_EYE_HEIGHT_RATIO

    if mouth.width > max_width or mouth.height > max_height:
        return False
    if mouth_center_y <= min_center_y:
        return False
    if _box_overlap_ratio(mouth, left_eye) > MOUTH_EYE_MAX_OVERLAP_RATIO:
        return False
    if _box_overlap_ratio(mouth, right_eye) > MOUTH_EYE_MAX_OVERLAP_RATIO:
        return False

    return True


def _box_overlap_ratio(first: BoundingBox, second: BoundingBox) -> float:
    left = max(first.x, second.x)
    top = max(first.y, second.y)
    right = min(first.x + first.width, second.x + second.width)
    bottom = min(first.y + first.height, second.y + second.height)
    if right <= left or bottom <= top:
        return 0.0
    overlap = (right - left) * (bottom - top)
    smaller_area = min(first.width * first.height, second.width * second.height)
    return overlap / max(1, smaller_area)


def _clean_grounded_sam_mask(
    mask: np.ndarray,
    box: BoundingBox,
    image_width: int,
    image_height: int,
) -> np.ndarray | None:
    # SAM 결과가 프롬프트 박스 밖으로 번지는 경우를 막고, 작은 구멍/노이즈를 정리합니다.
    prompt_box = _expand_box(
        box,
        image_width=image_width,
        image_height=image_height,
        scale_x=1.35,
        scale_y=1.35,
    )
    clipped = (mask.astype(np.uint8) * 255)
    prompt_region = np.zeros((image_height, image_width), dtype=np.uint8)
    prompt_region[
        prompt_box.y : prompt_box.y + prompt_box.height,
        prompt_box.x : prompt_box.x + prompt_box.width,
    ] = 255
    clipped[prompt_region == 0] = 0
    clipped = _close_mask(clipped, size=5)
    clipped = _open_mask(clipped, size=3)

    components = _connected_components(clipped)
    if not components:
        return None

    box_center_x = box.x + box.width / 2
    box_center_y = box.y + box.height / 2
    best = min(
        components,
        key=lambda component: (
            -component.area,
            abs(component.center_x - box_center_x) + abs(component.center_y - box_center_y),
        ),
    )
    output = np.zeros_like(clipped)
    region = clipped[
        best.bbox.y : best.bbox.y + best.bbox.height,
        best.bbox.x : best.bbox.x + best.bbox.width,
    ]
    output[
        best.bbox.y : best.bbox.y + best.bbox.height,
        best.bbox.x : best.bbox.x + best.bbox.width,
    ][region > 0] = 255
    if int((output > 0).sum()) < 16:
        return None
    return output


def _segment_grounded_boxes_with_sam(
    image: Image.Image,
    boxes: dict[str, BoundingBox],
) -> dict[str, np.ndarray]:
    model, processor, device = _load_sam()
    generated_part_names = ["left_eye", "right_eye", "mouth"]
    input_boxes = [[_box_to_xyxy(boxes[name]) for name in generated_part_names]]
    inputs = processor(image, input_boxes=input_boxes, return_tensors="pt").to(device)

    import torch

    with torch.no_grad():
        outputs = model(**inputs)

    masks_tensor = processor.post_process_masks(
        outputs.pred_masks.detach().cpu(),
        inputs["original_sizes"].detach().cpu(),
        inputs["reshaped_input_sizes"].detach().cpu(),
    )[0]
    scores = outputs.iou_scores.detach().cpu().numpy()[0]
    masks = masks_tensor.numpy()

    part_masks: dict[str, np.ndarray] = {}
    for index, name in enumerate(generated_part_names):
        selected = _select_sam_mask(masks[index], scores[index])
        cleaned = _clean_grounded_sam_mask(
            selected,
            boxes[name],
            image_width=image.width,
            image_height=image.height,
        )
        if cleaned is None:
            logger.warning(
                "SAM failed to create a stable mask; using inferred ellipse mask. part=%s box=%s",
                name,
                asdict(boxes[name]),
            )
            cleaned = _ellipse_mask_from_box(boxes[name], image.width, image.height)
        part_masks[name] = cleaned

    # The source image intentionally contains no generated nose. We still
    # produce a nose asset so the downstream face schema and animation manifest
    # remain stable; its geometry comes from the detected eye positions.
    part_masks["nose"] = _build_synthetic_nose_mask(part_masks, image.width, image.height)
    part_masks = _repair_unstable_face_part_masks(part_masks, image.width, image.height)
    return part_masks


def _repair_unstable_face_part_masks(
    part_masks: dict[str, np.ndarray],
    image_width: int,
    image_height: int,
) -> dict[str, np.ndarray]:
    left_eye = _bbox_from_mask(_as_binary_mask(part_masks["left_eye"]))
    right_eye = _bbox_from_mask(_as_binary_mask(part_masks["right_eye"]))
    repaired_masks = dict(part_masks)

    if not _is_plausible_eye_pair(left_eye, right_eye, image_width, image_height):
        repaired_left, repaired_right = _infer_eye_pair_boxes(
            left_eye,
            right_eye,
            image_width,
            image_height,
        )
        repaired_masks["left_eye"] = _ellipse_mask_from_box(
            repaired_left,
            image_width,
            image_height,
        )
        repaired_masks["right_eye"] = _ellipse_mask_from_box(
            repaired_right,
            image_width,
            image_height,
        )
        repaired_masks["nose"] = _build_synthetic_nose_mask(
            repaired_masks,
            image_width,
            image_height,
        )
        logger.warning(
            "Repaired unstable eye masks with inferred geometry. left=%s right=%s repaired_left=%s repaired_right=%s",
            asdict(left_eye),
            asdict(right_eye),
            asdict(repaired_left),
            asdict(repaired_right),
        )

    left_eye = _bbox_from_mask(_as_binary_mask(repaired_masks["left_eye"]))
    right_eye = _bbox_from_mask(_as_binary_mask(repaired_masks["right_eye"]))
    mouth = _bbox_from_mask(_as_binary_mask(repaired_masks["mouth"]))

    if _is_plausible_mouth_box(mouth, left_eye, right_eye, image_width, image_height):
        return repaired_masks

    inferred_mouth_box = _infer_missing_face_part_box(
        "mouth",
        left_eye,
        right_eye,
        image_width,
        image_height,
    )
    repaired_masks["mouth"] = _ellipse_mask_from_box(
        inferred_mouth_box,
        image_width,
        image_height,
    )
    repaired_masks["nose"] = _build_synthetic_nose_mask(repaired_masks, image_width, image_height)
    logger.warning(
        "Repaired unstable mouth mask with inferred geometry. detected=%s inferred=%s",
        asdict(mouth),
        asdict(inferred_mouth_box),
    )
    return repaired_masks


def _build_synthetic_nose_mask(
    part_masks: dict[str, np.ndarray],
    image_width: int,
    image_height: int,
) -> np.ndarray:
    left_eye = _bbox_from_mask(_as_binary_mask(part_masks["left_eye"]))
    right_eye = _bbox_from_mask(_as_binary_mask(part_masks["right_eye"]))
    nose_box = _infer_missing_face_part_box(
        "nose",
        left_eye,
        right_eye,
        image_width,
        image_height,
    )
    return _ellipse_mask_from_box(nose_box, image_width, image_height)


def _sample_face_reference_colors(
    rgb: np.ndarray,
    part_masks: dict[str, np.ndarray],
) -> list[np.ndarray]:
    colors: list[np.ndarray] = []
    for name in ("left_eye", "right_eye", "mouth"):
        pixels = rgb[_as_binary_mask(part_masks[name]) > 0]
        if pixels.size == 0:
            continue
        colors.append(np.median(pixels.astype(np.int16), axis=0))
    return colors


def _ellipse_mask_from_box(
    box: BoundingBox,
    image_width: int,
    image_height: int,
) -> np.ndarray:
    mask = Image.new("L", (image_width, image_height), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse(
        (
            box.x,
            box.y,
            box.x + box.width,
            box.y + box.height,
        ),
        fill=255,
    )
    return np.array(mask, dtype=np.uint8)


def _box_to_xyxy(box: BoundingBox) -> list[int]:
    return [box.x, box.y, box.x + box.width, box.y + box.height]


def _connected_components(mask: np.ndarray) -> list[_Component]:
    # OpenCV 없이 연결 요소를 찾기 위한 작은 8-neighbor flood fill입니다.
    binary = np.asarray(mask) > 0
    height, width = binary.shape
    visited = np.zeros_like(binary, dtype=bool)
    components: list[_Component] = []

    for start_y, start_x in np.argwhere(binary):
        if visited[start_y, start_x]:
            continue
        stack = [(int(start_x), int(start_y))]
        visited[start_y, start_x] = True
        xs: list[int] = []
        ys: list[int] = []
        while stack:
            x, y = stack.pop()
            xs.append(x)
            ys.append(y)
            for next_y in range(max(0, y - 1), min(height, y + 2)):
                for next_x in range(max(0, x - 1), min(width, x + 2)):
                    if visited[next_y, next_x] or not binary[next_y, next_x]:
                        continue
                    visited[next_y, next_x] = True
                    stack.append((next_x, next_y))

        area = len(xs)
        min_x = min(xs)
        min_y = min(ys)
        max_x = max(xs) + 1
        max_y = max(ys) + 1
        components.append(
            _Component(
                bbox=BoundingBox(min_x, min_y, max_x - min_x, max_y - min_y),
                area=area,
                center_x=float(sum(xs) / area),
                center_y=float(sum(ys) / area),
            )
        )
    return components


def _dilate_mask(mask: np.ndarray, size: int, iterations: int = 1) -> np.ndarray:
    # Pillow MaxFilter로 OpenCV dilate와 같은 역할을 합니다.
    output = Image.fromarray(_as_binary_mask(mask)).convert("L")
    for _ in range(iterations):
        output = output.filter(ImageFilter.MaxFilter(size))
    return np.array(output, dtype=np.uint8)


def _erode_mask(mask: np.ndarray, size: int, iterations: int = 1) -> np.ndarray:
    # Pillow MinFilter로 OpenCV erode와 같은 역할을 합니다.
    output = Image.fromarray(_as_binary_mask(mask)).convert("L")
    for _ in range(iterations):
        output = output.filter(ImageFilter.MinFilter(size))
    return np.array(output, dtype=np.uint8)


def _close_mask(mask: np.ndarray, size: int) -> np.ndarray:
    return _erode_mask(_dilate_mask(mask, size), size)


def _open_mask(mask: np.ndarray, size: int) -> np.ndarray:
    return _dilate_mask(_erode_mask(mask, size), size)


def _as_binary_mask(mask: np.ndarray) -> np.ndarray:
    return (np.asarray(mask) > 0).astype(np.uint8) * 255


def _expand_box(
    box: BoundingBox,
    image_width: int,
    image_height: int,
    scale_x: float,
    scale_y: float,
) -> BoundingBox:
    center_x = box.x + box.width / 2
    center_y = box.y + box.height / 2
    width = max(8, int(round(box.width * scale_x)))
    height = max(8, int(round(box.height * scale_y)))
    expanded = BoundingBox(
        x=int(round(center_x - width / 2)),
        y=int(round(center_y - height / 2)),
        width=width,
        height=height,
    )
    return _clamp_box(expanded, image_width, image_height)


def _load_grounding_dino():
    global _grounding_dino_model

    if _grounding_dino_model is not None:
        return _grounding_dino_model

    import torch
    from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor

    with _grounding_dino_lock:
        if _grounding_dino_model is not None:
            return _grounding_dino_model

        started_at = time.perf_counter()
        if torch.cuda.is_available():
            device = "cuda"
        elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            device = "mps"
        else:
            device = "cpu"

        try:
            logger.info(
                "GroundingDINO 얼굴 파츠 탐지 모델 로드를 시작합니다. 모델=%s 장치=%s 로컬파일만사용=%s",
                GROUNDING_DINO_MODEL_ID,
                device,
                True,
            )
            processor = AutoProcessor.from_pretrained(GROUNDING_DINO_MODEL_ID, local_files_only=True)
            model = AutoModelForZeroShotObjectDetection.from_pretrained(
                GROUNDING_DINO_MODEL_ID,
                local_files_only=True,
            ).to(device)
        except OSError:
            logger.info(
                "GroundingDINO 얼굴 파츠 탐지 모델 로드를 시작합니다. 모델=%s 장치=%s 로컬파일만사용=%s",
                GROUNDING_DINO_MODEL_ID,
                device,
                False,
            )
            processor = AutoProcessor.from_pretrained(GROUNDING_DINO_MODEL_ID)
            model = AutoModelForZeroShotObjectDetection.from_pretrained(
                GROUNDING_DINO_MODEL_ID,
            ).to(device)
        model.eval()
        logger.info(
            "GroundingDINO 얼굴 파츠 탐지 모델 로드 완료. 모델=%s 장치=%s 소요시간Ms=%s",
            GROUNDING_DINO_MODEL_ID,
            device,
            int((time.perf_counter() - started_at) * 1000),
        )
        _grounding_dino_model = (model, processor, device)
        return _grounding_dino_model


def _post_process_grounded_detection(
    processor: Any,
    outputs: Any,
    input_ids: Any,
    target_sizes: list[tuple[int, int]],
    box_threshold: float,
    text_threshold: float,
) -> dict[str, Any]:
    try:
        return processor.post_process_grounded_object_detection(
            outputs,
            input_ids,
            box_threshold=box_threshold,
            text_threshold=text_threshold,
            target_sizes=target_sizes,
        )[0]
    except TypeError:
        return processor.post_process_grounded_object_detection(
            outputs,
            input_ids,
            threshold=box_threshold,
            text_threshold=text_threshold,
            target_sizes=target_sizes,
        )[0]


def _load_sam():
    global _sam_model

    if _sam_model is not None:
        return _sam_model

    import torch
    from transformers import SamModel, SamProcessor

    with _sam_lock:
        if _sam_model is not None:
            return _sam_model

        started_at = time.perf_counter()
        if torch.cuda.is_available():
            device = "cuda"
        elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            device = "mps"
        else:
            device = "cpu"

        try:
            logger.info(
                "SAM 얼굴 파츠 분할 모델 로드를 시작합니다. 모델=%s 장치=%s 로컬파일만사용=%s",
                SAM_MODEL_ID,
                device,
                True,
            )
            processor = SamProcessor.from_pretrained(SAM_MODEL_ID, local_files_only=True)
            model = SamModel.from_pretrained(SAM_MODEL_ID, local_files_only=True).to(device)
        except OSError:
            logger.info(
                "SAM 얼굴 파츠 분할 모델 로드를 시작합니다. 모델=%s 장치=%s 로컬파일만사용=%s",
                SAM_MODEL_ID,
                device,
                False,
            )
            processor = SamProcessor.from_pretrained(SAM_MODEL_ID)
            model = SamModel.from_pretrained(SAM_MODEL_ID).to(device)
        model.eval()
        logger.info(
            "SAM 얼굴 파츠 분할 모델 로드 완료. 모델=%s 장치=%s 소요시간Ms=%s",
            SAM_MODEL_ID,
            device,
            int((time.perf_counter() - started_at) * 1000),
        )
        _sam_model = (model, processor, device)
        return _sam_model


def _select_sam_mask(candidate_masks: np.ndarray, candidate_scores: np.ndarray) -> np.ndarray:
    masks = np.asarray(candidate_masks)
    scores = np.asarray(candidate_scores).reshape(-1)
    if masks.ndim == 2:
        return masks > 0
    if masks.ndim == 3:
        mask_index = int(scores.argmax()) if len(scores) == masks.shape[0] else 0
        return masks[mask_index] > 0
    raise LLMException(message="SAM 마스크 응답 형식을 처리할 수 없습니다.")


def _clamp_box(box: BoundingBox, image_width: int, image_height: int) -> BoundingBox:
    x = max(0, min(box.x, image_width - 1))
    y = max(0, min(box.y, image_height - 1))
    right = max(x + 1, min(box.x + box.width, image_width))
    bottom = max(y + 1, min(box.y + box.height, image_height))
    return BoundingBox(x=x, y=y, width=right - x, height=bottom - y)


def _to_position(
    center: tuple[float, float],
    box: BoundingBox,
    image_width: int,
    image_height: int,
) -> FacePartPosition:
    center_x = int(round(center[0]))
    center_y = int(round(center[1]))
    return FacePartPosition(
        x=center_x,
        y=center_y,
        x_percent=round(center_x / image_width * 100, 2),
        y_percent=round(center_y / image_height * 100, 2),
        bbox=box,
    )


def _position_to_json(position: FacePartPosition) -> dict:
    return {
        "x": position.x,
        "y": position.y,
        "xPercent": position.x_percent,
        "yPercent": position.y_percent,
        "bbox": asdict(position.bbox),
    }


def _feature_to_manifest(
    name: str,
    box: BoundingBox,
    position: FacePartPosition,
    image_width: int,
    image_height: int,
) -> dict[str, Any]:
    width_percent = round(box.width / image_width * 100, 2)
    height_percent = round(box.height / image_height * 100, 2)
    return {
        "x": box.x,
        "y": box.y,
        "width": box.width,
        "height": box.height,
        "center_x": position.x,
        "center_y": position.y,
        "x_percent": position.x_percent,
        "y_percent": position.y_percent,
        "width_percent": width_percent,
        "height_percent": height_percent,
        "target": {
            "role": name,
            "center": {"x": position.x, "y": position.y},
            "size": {"width": box.width, "height": box.height},
            "bbox": asdict(box),
            "pivot": {"x": box.width // 2, "y": box.height // 2},
        },
    }


def _bbox_from_mask(mask: np.ndarray) -> BoundingBox:
    ys, xs = np.where(mask > 0)
    if len(xs) == 0 or len(ys) == 0:
        raise LLMException(message="인코딩된 파츠 마스크가 비어 있습니다.")

    x1 = int(xs.min())
    y1 = int(ys.min())
    x2 = int(xs.max()) + 1
    y2 = int(ys.max()) + 1
    return BoundingBox(x=x1, y=y1, width=x2 - x1, height=y2 - y1)


def _save_masked_part_crop(
    image: Image.Image,
    mask: np.ndarray,
    box: BoundingBox,
    output_path: Path,
    replacement_color: np.ndarray | None = None,
) -> FacePartImage:
    # 원본 RGB crop에 파츠 마스크를 alpha 채널로 입혀 투명 배경 PNG를 저장합니다.
    # 코는 생성 이미지에서 잘라낸 파츠가 아니라 합성 마스크를 같은 저장 경로로 통과시킵니다.
    crop = image.crop((box.x, box.y, box.x + box.width, box.y + box.height)).convert("RGBA")
    alpha = mask[box.y : box.y + box.height, box.x : box.x + box.width]
    crop_array = np.array(crop)
    crop_array[:, :, 3] = alpha
    if replacement_color is not None:
        crop_array[alpha > 0, :3] = np.asarray(replacement_color, dtype=np.uint8)
    crop_array[alpha == 0, :3] = 0
    crop = Image.fromarray(crop_array, mode="RGBA")
    crop.save(output_path)
    return _saved_image_from_path(output_path)


def _pick_nose_replacement_color(
    rgb: np.ndarray,
    part_masks: dict[str, np.ndarray],
) -> np.ndarray | None:
    colors = _sample_face_reference_colors(rgb, part_masks)
    if not colors:
        return None
    color = np.median(np.vstack(colors), axis=0)
    return np.clip(color, 0, 255).astype(np.uint8)


def _save_inpainted_image(
    rgb: np.ndarray,
    alpha: np.ndarray,
    part_masks: dict[str, np.ndarray],
    output_dir: Path,
    output_path: Path,
) -> FacePartImage:
    # 파츠 마스크를 합쳐 LaMa 입력 마스크를 만들고 디버깅용 마스크 이미지를 함께 저장합니다.
    mask = np.zeros(rgb.shape[:2], dtype=np.uint8)
    parts_mask = np.zeros(rgb.shape[:2], dtype=np.uint8)

    for name in FACE_PART_NAMES:
        parts_mask = np.maximum(parts_mask, _as_binary_mask(part_masks[name]))
        expanded_part_mask = _dilate_mask(part_masks[name], size=11)
        mask = np.maximum(mask, expanded_part_mask)

    nose_bridge_mask = _build_nose_bridge_inpaint_mask(part_masks, rgb.shape[1], rgb.shape[0])
    face_region_mask = _build_face_region_inpaint_mask(part_masks, rgb.shape[1], rgb.shape[0])
    mask = np.maximum(mask, nose_bridge_mask)
    mask = np.maximum(mask, face_region_mask)
    mask = _close_mask(mask, size=7)
    mask = _dilate_mask(mask, size=13)
    Image.fromarray(mask).convert("L").save(output_dir / "inpaint_mask.png")
    Image.fromarray(parts_mask).convert("L").save(output_dir / "parts_mask.png")
    Image.fromarray(nose_bridge_mask).convert("L").save(output_dir / "nose_bridge_mask.png")
    Image.fromarray(face_region_mask).convert("L").save(output_dir / "face_region_mask.png")

    lama_output = _try_lama_inpaint(rgb, mask)
    if lama_output is None:
        raise LLMException(message="LaMa 인페인팅에 실패했습니다.")

    rgba_output = np.dstack([lama_output, alpha.astype(np.uint8)])
    rgba_output[rgba_output[:, :, 3] == 0, :3] = 0
    Image.fromarray(rgba_output, mode="RGBA").save(output_path)
    return _saved_image_from_path(output_path)


def _build_nose_bridge_inpaint_mask(
    part_masks: dict[str, np.ndarray],
    image_width: int,
    image_height: int,
) -> np.ndarray:
    # Defense-in-depth for image models that ignore the "empty center" prompt:
    # always inpaint the central band between the eyes and mouth before adding
    # our runtime-synthesized nose asset.
    left_eye = _bbox_from_mask(_as_binary_mask(part_masks["left_eye"]))
    right_eye = _bbox_from_mask(_as_binary_mask(part_masks["right_eye"]))
    mouth = _bbox_from_mask(_as_binary_mask(part_masks["mouth"]))

    left_eye_center_x = left_eye.x + left_eye.width / 2
    right_eye_center_x = right_eye.x + right_eye.width / 2
    eye_center_x = (left_eye_center_x + right_eye_center_x) / 2
    eye_distance = max(1.0, abs(right_eye_center_x - left_eye_center_x))
    eye_bottom = max(left_eye.y + left_eye.height, right_eye.y + right_eye.height)
    mouth_top = mouth.y

    top = min(eye_bottom, mouth_top)
    bottom = max(eye_bottom, mouth_top)
    if bottom - top < image_height * 0.015:
        bottom = top + max(12, int(round(image_height * 0.035)))

    bridge_width = max(24, int(round(eye_distance * 0.72)))
    pad_y = max(12, int(round((bottom - top) * 0.32)))
    box = _clamp_box(
        BoundingBox(
            x=int(round(eye_center_x - bridge_width / 2)),
            y=int(round(top - pad_y)),
            width=bridge_width,
            height=int(round((bottom - top) + pad_y * 2)),
        ),
        image_width,
        image_height,
    )

    mask = Image.new("L", (image_width, image_height), 0)
    draw = ImageDraw.Draw(mask)
    radius = max(8, min(box.width, box.height) // 4)
    draw.rounded_rectangle(
        (
            box.x,
            box.y,
            box.x + box.width,
            box.y + box.height,
        ),
        radius=radius,
        fill=255,
    )
    return np.array(mask, dtype=np.uint8)


def _build_face_region_inpaint_mask(
    part_masks: dict[str, np.ndarray],
    image_width: int,
    image_height: int,
) -> np.ndarray:
    boxes = [_bbox_from_mask(_as_binary_mask(part_masks[name])) for name in FACE_PART_NAMES]
    left = min(box.x for box in boxes)
    top = min(box.y for box in boxes)
    right = max(box.x + box.width for box in boxes)
    bottom = max(box.y + box.height for box in boxes)

    face_width = right - left
    face_height = bottom - top
    pad_x = max(18, int(round(face_width * 0.22)))
    pad_y = max(18, int(round(face_height * 0.28)))
    box = _clamp_box(
        BoundingBox(
            x=left - pad_x,
            y=top - pad_y,
            width=face_width + pad_x * 2,
            height=face_height + pad_y * 2,
        ),
        image_width,
        image_height,
    )

    mask = Image.new("L", (image_width, image_height), 0)
    draw = ImageDraw.Draw(mask)
    radius = max(10, min(box.width, box.height) // 5)
    draw.rounded_rectangle(
        (
            box.x,
            box.y,
            box.x + box.width,
            box.y + box.height,
        ),
        radius=radius,
        fill=255,
    )
    return np.array(mask, dtype=np.uint8)


def _try_lama_inpaint(rgb: np.ndarray, mask: np.ndarray) -> np.ndarray | None:
    try:
        lama = _load_lama()
        image = Image.fromarray(rgb).convert("RGB")
        mask_image = Image.fromarray(mask).convert("L")
        output = lama(image, mask_image)
        output_rgb = np.array(output.convert("RGB"))
        if output_rgb.shape[:2] != rgb.shape[:2]:
            return None
        return output_rgb
    except Exception:
        logger.warning("LaMa 인페인팅에 실패했습니다.", exc_info=True)
        return None


def _load_lama():
    global _lama_model

    if _lama_model is not None:
        return _lama_model

    with _lama_lock:
        if _lama_model is not None:
            return _lama_model

        started_at = time.perf_counter()
        _ensure_lama_cv2_compatibility()

        from simple_lama_inpainting import SimpleLama

        logger.info("LaMa 얼굴 파츠 제거 인페인팅 모델 로드를 시작합니다.")
        _lama_model = SimpleLama()
        logger.info(
            "LaMa 얼굴 파츠 제거 인페인팅 모델 로드 완료. 소요시간Ms=%s",
            int((time.perf_counter() - started_at) * 1000),
        )
        return _lama_model


def _ensure_lama_cv2_compatibility() -> None:
    try:
        import cv2  # noqa: F401
    except ImportError as error:
        if "libGL.so.1" not in str(error):
            raise
        _install_lama_cv2_stub()


def _install_lama_cv2_stub() -> None:
    import sys
    import types

    if "cv2" in sys.modules:
        return

    cv2_stub = types.ModuleType("cv2")
    cv2_stub.INTER_NEAREST = 0
    cv2_stub.INTER_AREA = 3
    cv2_stub.resize = _cv2_stub_resize
    sys.modules["cv2"] = cv2_stub


def _cv2_stub_resize(
    image: np.ndarray,
    dsize: tuple[int, int] | None = None,
    fx: float | None = None,
    fy: float | None = None,
    interpolation: int | None = None,
) -> np.ndarray:
    source = np.asarray(image)
    if dsize is None:
        if fx is None or fy is None:
            raise ValueError("dsize 또는 fx/fy가 필요합니다.")
        target_width = max(1, int(round(source.shape[1] * fx)))
        target_height = max(1, int(round(source.shape[0] * fy)))
    else:
        target_width, target_height = dsize

    source_dtype = source.dtype
    if np.issubdtype(source_dtype, np.floating):
        pil_source = np.clip(source * 255, 0, 255).astype(np.uint8)
    else:
        pil_source = source

    pil_image = Image.fromarray(pil_source)
    resample = Image.Resampling.NEAREST if interpolation == 0 else Image.Resampling.BOX
    resized = pil_image.resize((target_width, target_height), resample=resample)
    output = np.asarray(resized)
    if np.issubdtype(source_dtype, np.floating):
        return (output.astype(source_dtype) / 255).astype(source_dtype, copy=False)
    return output.astype(source_dtype, copy=False)


def _save_animation_manifest(
    source_path: Path,
    image_width: int,
    image_height: int,
    boxes: dict[str, BoundingBox],
    positions: dict[str, FacePartPosition],
    inpainted_image: FacePartImage,
    output_path: Path,
) -> None:
    # 프론트에서 몸통/파츠를 다시 조립하고 감정 애니메이션을 적용할 때 사용하는 manifest입니다.
    parts = []
    for name in FACE_PART_NAMES:
        box = boxes[name]
        position = positions[name]
        parts.append(
            {
                "id": name,
                "role": name,
                "label": name,
                "file": f"{name}.png",
                "bbox": asdict(box),
                "pivot": {"x": position.x, "y": position.y},
                "z_index": ROLE_Z_INDEX[name],
            }
        )

    face_left = min(box.x for box in boxes.values())
    face_top = min(box.y for box in boxes.values())
    face_right = max(box.x + box.width for box in boxes.values())
    face_bottom = max(box.y + box.height for box in boxes.values())

    def mk_emo(
        lx=0,
        ly=0,
        rx=0,
        ry=0,
        nx=0,
        ny=-20,
        mx=0,
        my=0,
        eye_scale=1.0,
        nose_scale=0.72,
        mouth_scale=1.0,
        r=0,
    ) -> dict:
        return {
            "left_eye": {"offset_x": lx, "offset_y": ly, "scale": eye_scale, "rotation": r},
            "right_eye": {"offset_x": rx or lx, "offset_y": ry or ly, "scale": eye_scale, "rotation": -r},
            "nose": {"offset_x": nx, "offset_y": ny, "scale": nose_scale, "rotation": 0},
            "mouth": {"offset_x": mx, "offset_y": my, "scale": mouth_scale, "rotation": 0},
        }

    manifest = {
        "canvas": {"width": image_width, "height": image_height},
        "source_image": source_path.name,
        "body": {"file": inpainted_image.file_name, "z_index": ROLE_Z_INDEX["body"]},
        "parts": parts,
        "face": {
            "anchor_box": {
                "x": face_left,
                "y": face_top,
                "width": face_right - face_left,
                "height": face_bottom - face_top,
            },
            "features": {
                name: _feature_to_manifest(
                    name=name,
                    box=boxes[name],
                    position=positions[name],
                    image_width=image_width,
                    image_height=image_height,
                )
                for name in FACE_PART_NAMES
            },
            "expression_assets": {},
            "placement_rule": {
                "anchor": "center",
                "resize": "fit_to_target_size",
                "target_source": "face.features.{role}.target",
            },
            "default_emotion": "original",
            "emotions": {
                "neutral": {"label": "neutral", **mk_emo(nose_scale=0.6, mouth_scale=0.8, my=-4)},
                "smile": {"label": "smile", **mk_emo(ly=-4, ry=-4, my=2, nose_scale=0.65, mouth_scale=0.8)},
                "sad": {"label": "sad", **mk_emo(ly=2, ry=2, my=4, eye_scale=1.4, nose_scale=0.6, mouth_scale=0.75, r=-5)},
                "angry": {"label": "angry", **mk_emo(ly=-10, ry=-10, my=2, eye_scale=1.5, nose_scale=0.65, mouth_scale=0.8, r=10)},
                "talk": {"label": "talk", **mk_emo(nose_scale=0.72, my=-4, mouth_scale=0.85)},
                "original": {"label": "original", **mk_emo(my=-8, nose_scale=0.72, mouth_scale=0.9)},
            },
            "editor_defaults": mk_emo(),
        },
        "animations": {
            "blink_interval_ms": 3200,
            "mouth_interval_ms": 900,
        },
    }
    output_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def _saved_image_from_path(path: Path) -> FacePartImage:
    return FacePartImage(
        file_path=str(path),
        file_name=path.name,
        file_size_bytes=path.stat().st_size,
    )
