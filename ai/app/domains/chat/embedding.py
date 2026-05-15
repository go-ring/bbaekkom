import logging
import threading
import time
from typing import Literal

import torch
import torch.nn.functional as F
from transformers import AutoModel, AutoTokenizer

from app.core.executors import run_local_inference

logger = logging.getLogger(__name__)

CHAT_EMBEDDING_MODEL = "dragonkue/BGE-m3-ko"
CHAT_EMBEDDING_DIMENSIONS = 1024
CHAT_EMBEDDING_MAX_LENGTH = 1024

_model_lock = threading.Lock()
_tokenizer = None
_model = None
_device = None


async def create_chat_message_embeddings(
    texts: list[str],
    input_type: Literal["query", "passage"] = "passage",
) -> list[list[float]]:
    if not texts:
        return []

    return await run_local_inference(_create_embeddings_sync, texts, input_type)


def _create_embeddings_sync(
    texts: list[str],
    input_type: Literal["query", "passage"],
) -> list[list[float]]:
    tokenizer, model, device = _load_embedding_model()
    prefixed_texts = [
        f"{input_type}: {_normalize_embedding_input(text)}"
        for text in texts
    ]

    encoded = tokenizer(
        prefixed_texts,
        padding=True,
        truncation=True,
        max_length=CHAT_EMBEDDING_MAX_LENGTH,
        return_tensors="pt",
    )
    encoded = {key: value.to(device) for key, value in encoded.items()}

    with torch.no_grad():
        outputs = model(**encoded)
        embeddings = _mean_pool(
            token_embeddings=outputs.last_hidden_state,
            attention_mask=encoded["attention_mask"],
        )
        embeddings = F.normalize(embeddings, p=2, dim=1)

    result = embeddings.detach().cpu().tolist()
    for embedding in result:
        if len(embedding) != CHAT_EMBEDDING_DIMENSIONS:
            raise ValueError(
                f"Unexpected embedding dimension: expected={CHAT_EMBEDDING_DIMENSIONS}, "
                f"actual={len(embedding)}"
            )

    return result


def _load_embedding_model():
    global _tokenizer, _model, _device

    if _tokenizer is not None and _model is not None and _device is not None:
        return _tokenizer, _model, _device

    with _model_lock:
        if _tokenizer is not None and _model is not None and _device is not None:
            return _tokenizer, _model, _device

        started_at = time.perf_counter()
        device_name = "cuda" if torch.cuda.is_available() else "cpu"
        _device = torch.device(device_name)
        logger.info(
            "Chat embedding model loading started - model=%s device=%s",
            CHAT_EMBEDDING_MODEL,
            _device,
        )
        _tokenizer = AutoTokenizer.from_pretrained(CHAT_EMBEDDING_MODEL)
        _model = AutoModel.from_pretrained(CHAT_EMBEDDING_MODEL)
        _model.to(_device)
        _model.eval()
        logger.info(
            "Chat embedding model loaded - model=%s device=%s loadMs=%s",
            CHAT_EMBEDDING_MODEL,
            _device,
            int((time.perf_counter() - started_at) * 1000),
        )

    return _tokenizer, _model, _device


async def preload_chat_embedding_model() -> None:
    await run_local_inference(_load_embedding_model)


def _mean_pool(
    token_embeddings: torch.Tensor,
    attention_mask: torch.Tensor,
) -> torch.Tensor:
    input_mask_expanded = attention_mask.unsqueeze(-1).expand(token_embeddings.size()).float()
    summed = torch.sum(token_embeddings * input_mask_expanded, dim=1)
    counts = torch.clamp(input_mask_expanded.sum(dim=1), min=1e-9)
    return summed / counts


def _normalize_embedding_input(text: str) -> str:
    normalized = " ".join((text or "").split())
    return normalized if normalized else " "
