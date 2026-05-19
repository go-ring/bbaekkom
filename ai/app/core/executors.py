import asyncio
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import TypeVar

from app.core.config import settings

T = TypeVar("T")

EXTERNAL_API_EXECUTOR = ThreadPoolExecutor(
    max_workers=settings.external_api_thread_pool_size,
    thread_name_prefix="external-api",
)
TTS_EXECUTOR = ThreadPoolExecutor(
    max_workers=settings.tts_thread_pool_size,
    thread_name_prefix="tts",
)
LOCAL_INFERENCE_EXECUTOR = ThreadPoolExecutor(
    max_workers=settings.local_inference_thread_pool_size,
    thread_name_prefix="local-inference",
)
CPU_IO_EXECUTOR = ThreadPoolExecutor(
    max_workers=settings.cpu_io_thread_pool_size,
    thread_name_prefix="cpu-io",
)


async def run_external_api(func: Callable[..., T], *args, **kwargs) -> T:
    return await _run_in_executor(EXTERNAL_API_EXECUTOR, func, *args, **kwargs)


async def run_tts(func: Callable[..., T], *args, **kwargs) -> T:
    return await _run_in_executor(TTS_EXECUTOR, func, *args, **kwargs)


async def run_local_inference(func: Callable[..., T], *args, **kwargs) -> T:
    return await _run_in_executor(LOCAL_INFERENCE_EXECUTOR, func, *args, **kwargs)


async def run_cpu_io(func: Callable[..., T], *args, **kwargs) -> T:
    return await _run_in_executor(CPU_IO_EXECUTOR, func, *args, **kwargs)


async def _run_in_executor(
    executor: ThreadPoolExecutor,
    func: Callable[..., T],
    *args,
    **kwargs,
) -> T:
    loop = asyncio.get_running_loop()
    if kwargs:
        return await loop.run_in_executor(executor, lambda: func(*args, **kwargs))
    return await loop.run_in_executor(executor, func, *args)


def shutdown_executors() -> None:
    for executor in (
        EXTERNAL_API_EXECUTOR,
        TTS_EXECUTOR,
        LOCAL_INFERENCE_EXECUTOR,
        CPU_IO_EXECUTOR,
    ):
        executor.shutdown(wait=False, cancel_futures=True)

