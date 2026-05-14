import asyncio
import base64
import json
import logging
import queue
import threading
import time
from dataclasses import dataclass
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from google.api_core.client_options import ClientOptions
from google.cloud import speech
from google.oauth2 import service_account

from app.core.config import settings

logger = logging.getLogger(__name__)

AUDIO_QUEUE_TIMEOUT_SECONDS = 0.5
PREVIEW_AUDIO_IDLE_END_SECONDS = 2.0
PREVIEW_AUDIO_QUEUE_MAX_CHUNKS = 256
MAX_PREVIEW_AUDIO_CHUNK_BYTES = 64 * 1024
GOOGLE_PROVIDER = "google-cloud-speech"


@dataclass
class PreviewControlState:
    speech_started: bool = False
    sample_rate: int = 16000
    sequence: int = 0
    utterance_id: int = 0


@dataclass
class PreviewWorkerSession:
    utterance_id: int
    audio_queue: queue.Queue[bytes | None]
    stop_event: threading.Event
    thread: threading.Thread


async def handle_chat_preview_stream(websocket: WebSocket, chat_session_id: int) -> None:
    await websocket.accept()

    event_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    loop = asyncio.get_running_loop()
    state = PreviewControlState()
    current_worker: PreviewWorkerSession | None = None
    sender_task = asyncio.create_task(_send_preview_events(websocket, event_queue))

    def stop_worker(worker: PreviewWorkerSession | None) -> None:
        if not worker:
            return
        worker.stop_event.set()
        _signal_audio_queue_end(worker.audio_queue)

    def start_worker_for_current_utterance() -> PreviewWorkerSession:
        nonlocal current_worker
        stop_worker(current_worker)

        audio_queue: queue.Queue[bytes | None] = queue.Queue(
            maxsize=PREVIEW_AUDIO_QUEUE_MAX_CHUNKS
        )
        stop_event = threading.Event()
        utterance_id = state.utterance_id
        worker_thread = threading.Thread(
            target=_run_google_streaming_worker,
            kwargs={
                "audio_queue": audio_queue,
                "event_queue": event_queue,
                "loop": loop,
                "stop_event": stop_event,
                "chat_session_id": chat_session_id,
                "state": state,
                "utterance_id": utterance_id,
            },
            name=f"google-stt-preview-{chat_session_id}",
            daemon=True,
        )
        current_worker = PreviewWorkerSession(
            utterance_id=utterance_id,
            audio_queue=audio_queue,
            stop_event=stop_event,
            thread=worker_thread,
        )
        worker_thread.start()
        return current_worker

    try:
        while True:
            message = await websocket.receive()

            if "text" in message and message["text"] is not None:
                try:
                    payload = json.loads(message["text"])
                except json.JSONDecodeError:
                    await websocket.send_json(
                        _error_event(
                            "INVALID_PREVIEW_CONTROL_MESSAGE",
                            "Invalid preview control message.",
                        )
                    )
                    continue
                message_type = payload.get("type")

                if message_type == "speech_start":
                    data = payload.get("data") or {}
                    state.sample_rate = int(data.get("sampleRate") or 16000)
                    channel_count = int(data.get("channelCount") or 1)
                    encoding = str(data.get("encoding") or "PCM16LE")
                    if state.sample_rate != 16000 or channel_count != 1 or encoding != "PCM16LE":
                        await websocket.send_json(
                            _error_event(
                                "UNSUPPORTED_PREVIEW_AUDIO_FORMAT",
                                "Preview audio must be 16kHz PCM16LE mono.",
                            )
                        )
                        continue

                    state.speech_started = True
                    state.sequence = 0
                    state.utterance_id += 1
                    start_worker_for_current_utterance()
                    await websocket.send_json(
                        {
                            "type": "listening",
                            "data": {"chatSessionId": chat_session_id},
                        }
                    )
                    continue

                if message_type == "speech_end":
                    state.speech_started = False
                    stop_worker(current_worker)
                    continue

                if message_type == "ping":
                    await websocket.send_json({"type": "pong"})
                    continue

            if "bytes" in message and message["bytes"] is not None:
                if state.speech_started:
                    worker = current_worker
                    if (
                        worker is None
                        or worker.utterance_id != state.utterance_id
                        or not worker.thread.is_alive()
                    ):
                        worker = start_worker_for_current_utterance()
                    chunk = message["bytes"]
                    if len(chunk) == 0 or len(chunk) > MAX_PREVIEW_AUDIO_CHUNK_BYTES or len(chunk) % 2 != 0:
                        await websocket.send_json(
                            _error_event(
                                "INVALID_PREVIEW_AUDIO_CHUNK",
                                "Invalid preview audio chunk.",
                            )
                        )
                        continue
                    try:
                        worker.audio_queue.put_nowait(chunk)
                    except queue.Full:
                        logger.debug(
                            "Preview audio queue full; dropping chunk - chatSessionId=%s",
                            chat_session_id,
                        )
                        continue
                continue

            if message.get("type") == "websocket.disconnect":
                break
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.exception("Chat preview websocket failed - chatSessionId=%s", chat_session_id)
        try:
            await websocket.send_json(
                _error_event(
                    "STREAMING_STT_PROVIDER_ERROR",
                    "Real-time speech preview failed.",
                    {"detail": str(exc)},
                )
            )
        except Exception:
            pass
    finally:
        stop_worker(current_worker)
        sender_task.cancel()
        if current_worker and current_worker.thread.is_alive():
            current_worker.thread.join(timeout=1.0)


async def _send_preview_events(
    websocket: WebSocket,
    event_queue: asyncio.Queue[dict[str, Any]],
) -> None:
    while True:
        event = await event_queue.get()
        await websocket.send_json(event)


def _run_google_streaming_worker(
    audio_queue: queue.Queue[bytes | None],
    event_queue: asyncio.Queue[dict[str, Any]],
    loop: asyncio.AbstractEventLoop,
    stop_event: threading.Event,
    chat_session_id: int,
    state: PreviewControlState,
    utterance_id: int,
) -> None:
    try:
        client = _build_speech_client()
        streaming_config = speech.StreamingRecognitionConfig(
            config=speech.RecognitionConfig(
                encoding=speech.RecognitionConfig.AudioEncoding.LINEAR16,
                sample_rate_hertz=16000,
                language_code="ko-KR",
                enable_automatic_punctuation=True,
                model="latest_short",
            ),
            interim_results=True,
            single_utterance=False,
        )
        responses = client.streaming_recognize(
            config=streaming_config,
            requests=_audio_request_iterator(audio_queue, stop_event),
        )
        final_transcript_parts: list[str] = []

        for response in responses:
            if stop_event.is_set() or utterance_id != state.utterance_id:
                break
            for result in response.results:
                if not result.alternatives:
                    continue
                transcript = result.alternatives[0].transcript.strip()
                if not transcript:
                    continue
                if result.is_final:
                    final_transcript_parts.append(transcript)
                    preview_transcript = _join_transcript_parts(final_transcript_parts)
                else:
                    preview_transcript = _join_transcript_parts(
                        [*final_transcript_parts, transcript]
                    )
                state.sequence += 1
                asyncio.run_coroutine_threadsafe(
                    event_queue.put(
                        {
                            "type": "stt_preview",
                            "data": {
                                "chatSessionId": chat_session_id,
                                "transcript": preview_transcript,
                                "isFinal": bool(result.is_final),
                                "sequence": state.sequence,
                                "stability": float(result.stability or 0.0),
                                "provider": GOOGLE_PROVIDER,
                            },
                        }
                    ),
                    loop,
                )
    except Exception as exc:
        if stop_event.is_set() or utterance_id != state.utterance_id:
            return
        logger.warning("Google STT preview failed - chatSessionId=%s detail=%s", chat_session_id, exc)
        asyncio.run_coroutine_threadsafe(
            event_queue.put(
                _error_event(
                    "STREAMING_STT_PROVIDER_ERROR",
                    "Real-time speech preview failed.",
                    {"detail": str(exc)},
                )
            ),
            loop,
        )


def _audio_request_iterator(
    audio_queue: queue.Queue[bytes | None],
    stop_event: threading.Event,
):
    has_sent_audio = False
    last_audio_monotonic = time.monotonic()

    while not stop_event.is_set():
        try:
            chunk = audio_queue.get(timeout=AUDIO_QUEUE_TIMEOUT_SECONDS)
        except queue.Empty:
            if (
                has_sent_audio
                and time.monotonic() - last_audio_monotonic
                >= PREVIEW_AUDIO_IDLE_END_SECONDS
            ):
                break
            continue
        if chunk is None:
            break
        if chunk:
            has_sent_audio = True
            last_audio_monotonic = time.monotonic()
            yield speech.StreamingRecognizeRequest(audio_content=chunk)


def _build_speech_client() -> speech.SpeechClient:
    credentials, _ = _load_google_credentials()
    api_endpoint = (
        "speech.googleapis.com"
        if settings.google_cloud_region == "global"
        else f"{settings.google_cloud_region}-speech.googleapis.com"
    )
    return speech.SpeechClient(
        credentials=credentials,
        client_options=ClientOptions(api_endpoint=api_endpoint),
    )


def _load_google_credentials():
    if not settings.google_service_account_base64:
        raise RuntimeError("GOOGLE_SERVICE_ACCOUNT_BASE64 is required for Google STT preview.")

    decoded_json = base64.b64decode(
        settings.google_service_account_base64.strip(),
        validate=True,
    ).decode("utf-8")
    service_account_info = json.loads(decoded_json)
    credentials = service_account.Credentials.from_service_account_info(service_account_info)
    quota_project_id = settings.google_cloud_project or service_account_info.get("project_id")
    if quota_project_id and hasattr(credentials, "with_quota_project"):
        credentials = credentials.with_quota_project(quota_project_id)
    return credentials, service_account_info.get("project_id")


def _join_transcript_parts(parts: list[str]) -> str:
    return " ".join(part.strip() for part in parts if part.strip())


def _signal_audio_queue_end(audio_queue: queue.Queue[bytes | None]) -> None:
    try:
        audio_queue.put_nowait(None)
        return
    except queue.Full:
        pass

    try:
        audio_queue.get_nowait()
    except queue.Empty:
        pass
    try:
        audio_queue.put_nowait(None)
    except queue.Full:
        logger.debug("Preview audio queue full; failed to enqueue stop signal.")


def _error_event(code: str, message: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "code": code,
        "message": message,
    }
    if data:
        payload.update(data)
    return {
        "type": "error",
        "data": payload,
    }
