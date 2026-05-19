import asyncio
import logging
import time
import uuid

from fastapi import UploadFile

from app.core.exceptions import ValidationException
from app.domains.character_generation.schemas import (
    CharacterGenerateData,
    CharacterGenerateRequest,
    CharacterGenerateResponse,
)
from app.domains.character_persona.service import generate_character_persona_from_bytes
from app.domains.vision_generator.service import generate_character_image_data_from_bytes

ALLOWED_IMAGE_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024

logger = logging.getLogger(__name__)


async def generate_character(
    request: CharacterGenerateRequest,
    image: UploadFile | None,
) -> CharacterGenerateResponse:
    request_id = uuid.uuid4().hex[:12]
    started_at = time.perf_counter()
    image_bytes, mime_type, file_name = await _read_required_image(image)
    logger.info(
        "Character generation request accepted - requestId=%s fileName=%s mimeType=%s imageBytes=%s objectName=%s personalities=%s",
        request_id,
        file_name,
        mime_type,
        len(image_bytes),
        request.object_name,
        len(request.available_personalities),
    )

    persona_task = asyncio.create_task(
        generate_character_persona_from_bytes(
            request=request,
            image_bytes=image_bytes,
            mime_type=mime_type,
            file_name=file_name,
        )
    )
    image_task = asyncio.create_task(
        generate_character_image_data_from_bytes(
            image_bytes=image_bytes,
            mime_type=mime_type,
            file_name=file_name,
        )
    )
    logger.info(
        "Character generation subtasks started - requestId=%s",
        request_id,
    )

    try:
        character, generated_data = await asyncio.gather(persona_task, image_task)
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started_at) * 1000)
        logger.exception(
            "Character generation failed - requestId=%s elapsedMs=%s personaDone=%s imageDone=%s error=%s",
            request_id,
            elapsed_ms,
            persona_task.done(),
            image_task.done(),
            str(exc),
        )
        for task in (persona_task, image_task):
            if not task.done():
                task.cancel()

        await asyncio.gather(persona_task, image_task, return_exceptions=True)
        raise

    elapsed_ms = int((time.perf_counter() - started_at) * 1000)
    logger.info(
        "Character generation subtasks completed - requestId=%s elapsedMs=%s objectName=%s personalityId=%s voiceType=%s imageSize=%sx%s faceParts=%s",
        request_id,
        elapsed_ms,
        character.object_name,
        character.personality.personality_id,
        character.voice_type,
        generated_data.image.width,
        generated_data.image.height,
        ["leftEye", "rightEye", "nose", "mouth"],
    )

    return CharacterGenerateResponse(
        status=200,
        message="캐릭터 생성 성공",
        data=CharacterGenerateData(
            character=character,
            image=generated_data.image,
            face_position=generated_data.face_position,
        ),
    )


async def _read_required_image(file: UploadFile | None) -> tuple[bytes, str, str]:
    if not file:
        raise ValidationException(
            message="Image file is required to generate character.",
            data={"field": "image"},
        )

    try:
        content = await file.read()
    finally:
        await file.close()

    mime_type = file.content_type or ""
    if mime_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise ValidationException(
            message="Unsupported image content type.",
            data={
                "contentType": mime_type,
                "supportedContentTypes": sorted(ALLOWED_IMAGE_CONTENT_TYPES),
            },
        )

    if not content:
        raise ValidationException(message="Uploaded image file is empty.")

    if len(content) > MAX_IMAGE_BYTES:
        raise ValidationException(
            message="Uploaded image file is too large.",
            data={"maxBytes": MAX_IMAGE_BYTES, "actualBytes": len(content)},
        )

    return content, mime_type, file.filename or "cutout-image.png"
