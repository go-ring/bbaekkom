import audioop
import logging
import math
import os
import tempfile
import threading
import wave
from dataclasses import asdict, dataclass
from typing import Any

from app.core.exceptions import STTModelException, STTValidationException

logger = logging.getLogger(__name__)

_silero_vad_model: Any | None = None
_silero_vad_lock = threading.RLock()

TARGET_SAMPLE_RATE = 16_000
TARGET_SAMPLE_WIDTH = 2
VAD_PADDING_MS = 200
SILERO_VAD_THRESHOLD = 0.35
SILERO_MIN_SPEECH_DURATION_MS = 150
SILERO_MIN_SILENCE_DURATION_MS = 100
MIN_AUDIO_SECONDS = 0.25
MIN_RMS = 80.0
TARGET_RMS = 3_000.0
MAX_PEAK = 32_000
LOW_SPEECH_RMS_THRESHOLD = 1_200.0
LOW_SPEECH_TARGET_RMS = 2_200.0
LOW_SPEECH_MAX_GAIN = 2.5
SPEECH_ENHANCE_LOW_HZ = 80
SPEECH_ENHANCE_HIGH_HZ = 7_600
SPEAKER_DIARIZATION_ENABLED = True
SPEAKER_WINDOW_MS = 800
SPEAKER_MIN_WINDOW_MS = 300
SPEAKER_MERGE_GAP_MS = 220
SPEAKER_PAD_MS = 120
SPEAKER_MIN_CLUSTER_WINDOWS = 1
SPEAKER_MIN_PRIMARY_RATIO = 0.2
SPEAKER_MIN_SEPARATION = 0.35


@dataclass(frozen=True)
class AudioMetrics:
    duration_seconds: float
    rms: float
    peak: int
    silence_ratio: float

    def to_log_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class PreprocessResult:
    file_path: str
    input_metrics: AudioMetrics
    output_metrics: AudioMetrics
    speech_detected: bool

    def to_log_dict(self) -> dict:
        return asdict(self)


def preprocess_for_stt(file_path: str) -> PreprocessResult:
    """
    Qwen3-ASR 입력을 위한 오디오 전처리 파이프라인입니다.

    처리 순서:
    1. WAV PCM을 mono/16kHz/16-bit로 통일
    2. duration, RMS, peak, silence ratio 측정
    3. Silero VAD로 앞뒤 무음 제거
    4. Silero VAD 음성 구간 중 RMS가 낮은 구간만 선별적으로 gain 적용
    5. RMS/peak 기준 볼륨 정규화
    6. 전처리된 임시 WAV 파일 생성
    """
    pcm, sample_rate = _load_wav_as_mono_16k_pcm(file_path)
    pcm = _reduce_noise_and_enhance_speech(pcm, sample_rate)
    input_speech_timestamps = _get_silero_speech_timestamps(pcm, sample_rate)
    input_metrics = _measure_metrics(pcm, sample_rate, input_speech_timestamps)
    _validate_audio(input_metrics)
    primary_speech_timestamps = _select_primary_speaker_timestamps(
        pcm,
        sample_rate,
        input_speech_timestamps,
    )
    if not primary_speech_timestamps:
        raise STTValidationException(
            message="인식할 수 있는 음성이 감지되지 않았습니다.",
            data={"input_metrics": input_metrics.to_log_dict()},
        )

    trimmed_pcm, speech_detected, trim_start_sample = _trim_silence_with_vad(
        pcm,
        primary_speech_timestamps,
    )
    if not speech_detected:
        raise STTValidationException(
            message="인식할 수 있는 음성이 감지되지 않았습니다.",
            data={"input_metrics": input_metrics.to_log_dict()},
        )
    trimmed_speech_timestamps = _shift_speech_timestamps(
        primary_speech_timestamps,
        trim_start_sample,
        len(trimmed_pcm) // TARGET_SAMPLE_WIDTH,
    )
    boosted_pcm = _boost_low_volume_speech_segments(
        trimmed_pcm,
        trimmed_speech_timestamps,
    )
    normalized_pcm = _normalize_pcm(boosted_pcm)
    output_metrics = _measure_metrics(normalized_pcm, sample_rate, trimmed_speech_timestamps)
    _validate_audio(output_metrics)

    output_path = _write_temp_wav(normalized_pcm, sample_rate)
    result = PreprocessResult(
        file_path=output_path,
        input_metrics=input_metrics,
        output_metrics=output_metrics,
        speech_detected=speech_detected,
    )
    logger.info("STT 오디오 전처리 완료: %s", result.to_log_dict())
    return result


def _load_wav_as_mono_16k_pcm(file_path: str) -> tuple[bytes, int]:
    try:
        with wave.open(file_path, "rb") as wav_file:
            channels = wav_file.getnchannels()
            sample_width = wav_file.getsampwidth()
            sample_rate = wav_file.getframerate()
            compression = wav_file.getcomptype()
            raw_pcm = wav_file.readframes(wav_file.getnframes())
    except wave.Error as exc:
        raise STTValidationException(
            message="올바른 WAV 오디오 파일이 아닙니다.",
            data={"detail": str(exc)},
        ) from exc

    if compression != "NONE":
        raise STTValidationException(
            message="압축되지 않은 PCM WAV 파일만 지원합니다.",
            data={"compression": compression},
        )

    if channels < 1:
        raise STTValidationException(message="WAV 채널 정보가 올바르지 않습니다.")

    if sample_width not in {1, 2, 3, 4}:
        raise STTValidationException(
            message="지원하지 않는 WAV sample width입니다.",
            data={"sample_width": sample_width},
        )

    pcm = raw_pcm
    width = sample_width

    if width == 1:
        pcm = audioop.bias(pcm, width, -128)

    if channels == 2:
        pcm = audioop.tomono(pcm, width, 0.5, 0.5)
    elif channels > 2:
        raise STTValidationException(
            message="mono 또는 stereo WAV 파일만 지원합니다.",
            data={"channels": channels},
        )

    if width != TARGET_SAMPLE_WIDTH:
        pcm = audioop.lin2lin(pcm, width, TARGET_SAMPLE_WIDTH)

    if sample_rate != TARGET_SAMPLE_RATE:
        pcm, _ = audioop.ratecv(
            pcm,
            TARGET_SAMPLE_WIDTH,
            1,
            sample_rate,
            TARGET_SAMPLE_RATE,
            None,
        )

    return pcm, TARGET_SAMPLE_RATE


def _reduce_noise_and_enhance_speech(pcm: bytes, sample_rate: int) -> bytes:
    if not pcm:
        return pcm

    try:
        import numpy as np
        from scipy import signal
    except Exception:
        logger.warning("잡음 제거 의존성을 사용할 수 없어 원본 오디오를 사용합니다.", exc_info=True)
        return pcm

    try:
        samples = np.frombuffer(pcm, dtype=np.int16).astype(np.float32)
        if samples.size == 0:
            return pcm

        original_peak = float(np.max(np.abs(samples)))
        if original_peak <= 0:
            return pcm

        float_samples = samples / 32768.0
        enhanced = _apply_speech_band_filter(float_samples, sample_rate, signal)

        enhanced_peak = float(np.max(np.abs(enhanced)))
        if enhanced_peak <= 0 or not math.isfinite(enhanced_peak):
            return pcm

        target_peak = min(0.98, original_peak / 32768.0)
        if enhanced_peak > target_peak:
            enhanced = enhanced * (target_peak / enhanced_peak)

        int16_samples = np.clip(enhanced * 32768.0, -32768, 32767).astype(np.int16)
        return int16_samples.tobytes()
    except Exception:
        logger.warning("STT 잡음 제거 및 음성 보강에 실패해 원본 오디오를 사용합니다.", exc_info=True)
        return pcm


def _apply_speech_band_filter(float_samples: Any, sample_rate: int, signal: Any) -> Any:
    nyquist_hz = sample_rate / 2
    low = max(1.0, SPEECH_ENHANCE_LOW_HZ) / nyquist_hz
    high = min(SPEECH_ENHANCE_HIGH_HZ, nyquist_hz - 1.0) / nyquist_hz

    if not 0 < low < high < 1:
        return float_samples

    sos = signal.butter(4, [low, high], btype="bandpass", output="sos")

    if len(float_samples) <= 64:
        return signal.sosfilt(sos, float_samples)

    return signal.sosfiltfilt(sos, float_samples)


def _measure_metrics(
    pcm: bytes,
    sample_rate: int,
    speech_timestamps: list[dict[str, int]] | None = None,
) -> AudioMetrics:
    frame_count = len(pcm) // TARGET_SAMPLE_WIDTH
    duration_seconds = frame_count / sample_rate if sample_rate else 0.0

    if not pcm:
        return AudioMetrics(duration_seconds=0.0, rms=0.0, peak=0, silence_ratio=1.0)

    rms = float(audioop.rms(pcm, TARGET_SAMPLE_WIDTH))
    peak = int(audioop.max(pcm, TARGET_SAMPLE_WIDTH))
    silence_ratio = _calculate_silero_silence_ratio(
        speech_timestamps or [],
        frame_count,
    )

    return AudioMetrics(
        duration_seconds=round(duration_seconds, 3),
        rms=round(rms, 2),
        peak=peak,
        silence_ratio=round(silence_ratio, 3),
    )


def _get_silero_vad_model() -> Any:
    global _silero_vad_model

    if _silero_vad_model is not None:
        return _silero_vad_model

    with _silero_vad_lock:
        if _silero_vad_model is not None:
            return _silero_vad_model

        try:
            from silero_vad import load_silero_vad
        except Exception as exc:
            logger.exception("silero-vad 패키지 import에 실패했습니다.")
            raise STTModelException(
                message="Silero VAD 패키지가 설치되어 있지 않거나 import할 수 없습니다.",
                data={"detail": str(exc), "install": "pip install silero-vad"},
            ) from exc

        try:
            _silero_vad_model = load_silero_vad()
        except Exception as exc:
            logger.exception("Silero VAD 모델 로드에 실패했습니다.")
            raise STTModelException(
                message="Silero VAD 모델 로드에 실패했습니다.",
                data={"detail": str(exc)},
            ) from exc

    return _silero_vad_model


def preload_silero_vad_model() -> None:
    _get_silero_vad_model()


def _get_silero_speech_timestamps(pcm: bytes, sample_rate: int) -> list[dict[str, int]]:
    if not pcm:
        return []

    try:
        import torch
        from silero_vad import get_speech_timestamps
    except Exception as exc:
        logger.exception("Silero VAD 실행을 위한 패키지 import에 실패했습니다.")
        raise STTModelException(
            message="Silero VAD 실행 환경을 사용할 수 없습니다.",
            data={"detail": str(exc), "install": "pip install silero-vad torch"},
        ) from exc

    int16_audio = torch.frombuffer(bytearray(pcm), dtype=torch.int16)
    float_audio = int16_audio.to(torch.float32) / 32768.0

    try:
        with _silero_vad_lock:
            model = _get_silero_vad_model()
            _reset_silero_vad_state(model)
            try:
                timestamps = get_speech_timestamps(
                    float_audio,
                    model,
                    threshold=SILERO_VAD_THRESHOLD,
                    sampling_rate=sample_rate,
                    min_speech_duration_ms=SILERO_MIN_SPEECH_DURATION_MS,
                    min_silence_duration_ms=SILERO_MIN_SILENCE_DURATION_MS,
                    speech_pad_ms=VAD_PADDING_MS,
                )
            finally:
                _reset_silero_vad_state(model)
    except Exception as exc:
        logger.exception("Silero VAD 추론에 실패했습니다.")
        raise STTModelException(
            message="Silero VAD 추론에 실패했습니다.",
            data={"detail": str(exc)},
        ) from exc

    return [
        {"start": int(timestamp["start"]), "end": int(timestamp["end"])}
        for timestamp in timestamps
    ]


def _reset_silero_vad_state(model: Any) -> None:
    reset_states = getattr(model, "reset_states", None)
    if callable(reset_states):
        reset_states()


def _calculate_silero_silence_ratio(
    speech_timestamps: list[dict[str, int]],
    total_samples: int,
) -> float:
    if total_samples <= 0:
        return 1.0

    speech_samples = sum(
        max(0, min(timestamp["end"], total_samples) - max(timestamp["start"], 0))
        for timestamp in speech_timestamps
    )
    speech_ratio = min(1.0, speech_samples / total_samples)
    return 1.0 - speech_ratio


def _trim_silence_with_vad(
    pcm: bytes,
    speech_timestamps: list[dict[str, int]],
) -> tuple[bytes, bool, int]:
    if not speech_timestamps:
        return pcm, False, 0

    total_samples = len(pcm) // TARGET_SAMPLE_WIDTH
    trim_start_sample = max(0, speech_timestamps[0]["start"])
    trim_end_sample = min(total_samples, speech_timestamps[-1]["end"])

    if trim_start_sample >= trim_end_sample:
        return pcm, False, 0

    trim_start = trim_start_sample * TARGET_SAMPLE_WIDTH
    trim_end = trim_end_sample * TARGET_SAMPLE_WIDTH

    return pcm[trim_start:trim_end], True, trim_start_sample


def _shift_speech_timestamps(
    speech_timestamps: list[dict[str, int]],
    sample_offset: int,
    total_samples: int,
) -> list[dict[str, int]]:
    shifted_timestamps: list[dict[str, int]] = []

    for timestamp in speech_timestamps:
        start = max(0, min(total_samples, timestamp["start"] - sample_offset))
        end = max(start, min(total_samples, timestamp["end"] - sample_offset))

        if end > start:
            shifted_timestamps.append({"start": start, "end": end})

    return shifted_timestamps


def _select_primary_speaker_timestamps(
    pcm: bytes,
    sample_rate: int,
    speech_timestamps: list[dict[str, int]],
) -> list[dict[str, int]]:
    if not SPEAKER_DIARIZATION_ENABLED or len(speech_timestamps) < 2:
        return speech_timestamps

    try:
        import numpy as np
    except Exception:
        logger.warning("화자 분리 의존성을 사용할 수 없어 전체 음성 구간을 사용합니다.", exc_info=True)
        return speech_timestamps

    try:
        samples = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
        windows = _build_speaker_windows(
            speech_timestamps,
            sample_rate,
            len(samples),
        )
        if len(windows) < SPEAKER_MIN_CLUSTER_WINDOWS * 2:
            return speech_timestamps

        features = _extract_speaker_features(samples, windows, sample_rate, np)
        if features is None or len(features) != len(windows):
            return speech_timestamps

        labels, separation = _cluster_speaker_features(features, np)
        if labels is None or separation < SPEAKER_MIN_SEPARATION:
            return speech_timestamps

        primary_label = _choose_primary_speaker_label(windows, features, labels, np)
        selected_windows = [
            window for window, label in zip(windows, labels, strict=False)
            if label == primary_label
        ]
        selected_duration = sum(window["end"] - window["start"] for window in selected_windows)
        total_duration = sum(window["end"] - window["start"] for window in windows)
        if not selected_windows or selected_duration / max(total_duration, 1) < SPEAKER_MIN_PRIMARY_RATIO:
            return speech_timestamps

        return _merge_speaker_windows(selected_windows, sample_rate, len(samples))
    except Exception:
        logger.warning("주 화자 구간 선택에 실패해 전체 음성 구간을 사용합니다.", exc_info=True)
        return speech_timestamps


def _build_speaker_windows(
    speech_timestamps: list[dict[str, int]],
    sample_rate: int,
    total_samples: int,
) -> list[dict[str, int]]:
    window_size = int(sample_rate * (SPEAKER_WINDOW_MS / 1000))
    min_window_size = int(sample_rate * (SPEAKER_MIN_WINDOW_MS / 1000))
    windows: list[dict[str, int]] = []

    for timestamp in speech_timestamps:
        segment_start = max(0, min(total_samples, timestamp["start"]))
        segment_end = max(segment_start, min(total_samples, timestamp["end"]))
        cursor = segment_start

        while cursor < segment_end:
            window_end = min(segment_end, cursor + window_size)
            if window_end - cursor >= min_window_size:
                windows.append({"start": cursor, "end": window_end})
            cursor = window_end

    return windows


def _extract_speaker_features(
    samples: Any,
    windows: list[dict[str, int]],
    sample_rate: int,
    np: Any,
) -> Any | None:
    features = []
    band_edges = np.array([80, 180, 320, 560, 1_000, 1_800, 3_200, 5_200, 7_600])

    for window in windows:
        segment = samples[window["start"]:window["end"]]
        if segment.size == 0:
            continue

        rms = float(np.sqrt(np.mean(np.square(segment))) + 1e-8)
        centered = segment - float(np.mean(segment))
        zero_crossing_rate = float(np.mean(np.abs(np.diff(np.signbit(centered)))))
        windowed = centered * np.hanning(segment.size)
        spectrum = np.abs(np.fft.rfft(windowed)) + 1e-8
        freqs = np.fft.rfftfreq(segment.size, d=1 / sample_rate)
        spectral_sum = float(np.sum(spectrum))
        centroid = float(np.sum(freqs * spectrum) / spectral_sum)
        bandwidth = float(
            np.sqrt(np.sum(np.square(freqs - centroid) * spectrum) / spectral_sum),
        )
        band_energies = []

        for low_hz, high_hz in zip(band_edges[:-1], band_edges[1:], strict=False):
            mask = (freqs >= low_hz) & (freqs < high_hz)
            band_energies.append(float(np.log(np.mean(spectrum[mask]) + 1e-8)) if np.any(mask) else -18.0)

        features.append([
            np.log(rms),
            zero_crossing_rate,
            centroid / sample_rate,
            bandwidth / sample_rate,
            *band_energies,
        ])

    if len(features) != len(windows):
        return None

    feature_matrix = np.array(features, dtype=np.float32)
    mean = np.mean(feature_matrix, axis=0)
    std = np.std(feature_matrix, axis=0) + 1e-6
    return (feature_matrix - mean) / std


def _cluster_speaker_features(features: Any, np: Any) -> tuple[Any | None, float]:
    if len(features) < 2:
        return None, 0.0

    rms_feature = features[:, 0]
    low_index = int(np.argmin(rms_feature))
    high_index = int(np.argmax(rms_feature))
    if low_index == high_index:
        return None, 0.0

    centroids = np.stack([features[low_index], features[high_index]])
    labels = np.zeros(len(features), dtype=np.int32)

    for _ in range(12):
        distances = np.linalg.norm(features[:, None, :] - centroids[None, :, :], axis=2)
        next_labels = np.argmin(distances, axis=1)

        if np.array_equal(labels, next_labels):
            break

        labels = next_labels
        for cluster_index in range(2):
            cluster_features = features[labels == cluster_index]
            if len(cluster_features) > 0:
                centroids[cluster_index] = np.mean(cluster_features, axis=0)

    cluster_sizes = [int(np.sum(labels == index)) for index in range(2)]
    if min(cluster_sizes) < SPEAKER_MIN_CLUSTER_WINDOWS:
        return None, 0.0

    centroid_distance = float(np.linalg.norm(centroids[0] - centroids[1]))
    spread = float(
        np.mean([
            np.linalg.norm(features[index] - centroids[labels[index]])
            for index in range(len(features))
        ]),
    )
    separation = centroid_distance / max(spread, 1e-6)
    return labels, separation


def _choose_primary_speaker_label(
    windows: list[dict[str, int]],
    features: Any,
    labels: Any,
    np: Any,
) -> int:
    scores: list[tuple[float, int]] = []

    for label in (0, 1):
        label_mask = labels == label
        label_windows = [
            window for window, is_selected in zip(windows, label_mask, strict=False)
            if is_selected
        ]
        total_duration = sum(window["end"] - window["start"] for window in label_windows)
        mean_rms = float(np.mean(features[label_mask, 0]))
        scores.append((mean_rms + math.log(max(total_duration, 1)) * 0.1, label))

    return max(scores)[1]


def _merge_speaker_windows(
    windows: list[dict[str, int]],
    sample_rate: int,
    total_samples: int,
) -> list[dict[str, int]]:
    if not windows:
        return []

    merge_gap = int(sample_rate * (SPEAKER_MERGE_GAP_MS / 1000))
    pad = int(sample_rate * (SPEAKER_PAD_MS / 1000))
    merged: list[dict[str, int]] = []

    for window in sorted(windows, key=lambda item: item["start"]):
        start = max(0, window["start"] - pad)
        end = min(total_samples, window["end"] + pad)

        if merged and start - merged[-1]["end"] <= merge_gap:
            merged[-1]["end"] = max(merged[-1]["end"], end)
        else:
            merged.append({"start": start, "end": end})

    return merged


def _normalize_pcm(pcm: bytes) -> bytes:
    if not pcm:
        return pcm

    rms = audioop.rms(pcm, TARGET_SAMPLE_WIDTH)
    peak = audioop.max(pcm, TARGET_SAMPLE_WIDTH)
    if rms <= 0 or peak <= 0:
        return pcm

    rms_gain = TARGET_RMS / rms
    peak_gain = MAX_PEAK / peak
    gain = min(rms_gain, peak_gain)

    if not math.isfinite(gain) or gain <= 0:
        return pcm

    return audioop.mul(pcm, TARGET_SAMPLE_WIDTH, gain)


def _boost_low_volume_speech_segments(
    pcm: bytes,
    speech_timestamps: list[dict[str, int]],
) -> bytes:
    if not pcm or not speech_timestamps:
        return pcm

    chunks: list[bytes] = []
    cursor = 0
    total_samples = len(pcm) // TARGET_SAMPLE_WIDTH

    for timestamp in speech_timestamps:
        start_sample = max(0, min(total_samples, timestamp["start"]))
        end_sample = max(start_sample, min(total_samples, timestamp["end"]))
        start_byte = start_sample * TARGET_SAMPLE_WIDTH
        end_byte = end_sample * TARGET_SAMPLE_WIDTH

        if cursor < start_byte:
            chunks.append(pcm[cursor:start_byte])

        segment = pcm[start_byte:end_byte]
        chunks.append(_boost_segment_if_quiet(segment))
        cursor = end_byte

    if cursor < len(pcm):
        chunks.append(pcm[cursor:])

    return b"".join(chunks)


def _boost_segment_if_quiet(segment: bytes) -> bytes:
    if not segment:
        return segment

    rms = audioop.rms(segment, TARGET_SAMPLE_WIDTH)
    peak = audioop.max(segment, TARGET_SAMPLE_WIDTH)
    if rms <= 0 or peak <= 0 or rms >= LOW_SPEECH_RMS_THRESHOLD:
        return segment

    rms_gain = LOW_SPEECH_TARGET_RMS / rms
    peak_gain = MAX_PEAK / peak
    gain = min(LOW_SPEECH_MAX_GAIN, rms_gain, peak_gain)

    if not math.isfinite(gain) or gain <= 1.0:
        return segment

    return audioop.mul(segment, TARGET_SAMPLE_WIDTH, gain)


def _validate_audio(metrics: AudioMetrics) -> None:
    if metrics.duration_seconds < MIN_AUDIO_SECONDS:
        raise STTValidationException(
            message="오디오 길이가 너무 짧습니다.",
            data={"duration_seconds": metrics.duration_seconds},
        )

    if metrics.rms < MIN_RMS or metrics.peak <= 0:
        raise STTValidationException(
            message="오디오 신호가 너무 작거나 무음에 가깝습니다.",
            data={"rms": metrics.rms, "peak": metrics.peak},
        )


def _write_temp_wav(pcm: bytes, sample_rate: int) -> str:
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".preprocessed.wav")
    temp_path = temp_file.name

    try:
        with temp_file:
            pass

        with wave.open(temp_path, "wb") as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(TARGET_SAMPLE_WIDTH)
            wav_file.setframerate(sample_rate)
            wav_file.writeframes(pcm)

        return temp_path
    except Exception:
        if os.path.exists(temp_path):
            os.remove(temp_path)
        raise
