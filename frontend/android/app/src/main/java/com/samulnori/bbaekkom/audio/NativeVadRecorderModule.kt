package com.samulnori.bbaekkom.audio

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Process
import android.util.Base64
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.ArrayDeque
import java.util.UUID
import kotlin.concurrent.thread
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

class NativeVadRecorderModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
  private enum class RecorderState {
    IDLE,
    STARTING,
    RECORDING,
    STOPPING,
  }

  private data class RecorderConfig(
    val outputSampleRate: Int = OUTPUT_SAMPLE_RATE,
    val frameLength: Int = DEFAULT_FRAME_LENGTH,
    val voiceThresholdDb: Double = VOICE_THRESHOLD_DB,
    val noiseFloorMarginDb: Double = NOISE_FLOOR_MARGIN_DB,
    val preRollMs: Int = PRE_ROLL_MS,
    val silenceMs: Int = SILENCE_MS,
    val silenceKeepMs: Int = SILENCE_KEEP_MS,
    val maxUtteranceMs: Int = MAX_UTTERANCE_MS,
    val startupDiscardMs: Int = STARTUP_DISCARD_MS,
    val levelEventIntervalMs: Int = LEVEL_EVENT_INTERVAL_MS,
    val debugArtifactsEnabled: Boolean = true,
  )

  private val stateLock = Any()
  private var state = RecorderState.IDLE
  private var recorderThread: Thread? = null
  private var activeRecorder: AudioRecord? = null
  @Volatile private var stopRequested = false
  @Volatile private var commitOnStop = true
  private var config = RecorderConfig()
  private var lastUtterancePath: String? = null

  override fun getName(): String = MODULE_NAME

  @ReactMethod
  fun addListener(eventName: String) {
    // Required by NativeEventEmitter.
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    // Required by NativeEventEmitter.
  }

  @ReactMethod
  fun hasRecordAudioPermission(promise: Promise) {
    promise.resolve(hasRecordAudioPermission())
  }

  @ReactMethod
  fun start(options: ReadableMap?, promise: Promise) {
    synchronized(stateLock) {
      if (state == RecorderState.RECORDING || state == RecorderState.STARTING) {
        promise.resolve(null)
        return
      }

      if (!hasRecordAudioPermission()) {
        promise.reject("record_audio_permission_denied", "Record audio permission is required.")
        return
      }

      config = parseConfig(options)
      stopRequested = false
      commitOnStop = true
      state = RecorderState.STARTING
    }

    val selectedSampleRate = selectSampleRate()
    if (selectedSampleRate == null) {
      synchronized(stateLock) {
        state = RecorderState.IDLE
      }
      promise.reject("audio_record_unavailable", "No supported microphone sample rate was available.")
      return
    }

    val minBufferSize = AudioRecord.getMinBufferSize(
      selectedSampleRate,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
    )
    if (minBufferSize <= 0) {
      synchronized(stateLock) {
        state = RecorderState.IDLE
      }
      promise.reject("audio_record_buffer_unavailable", "Could not allocate microphone buffer.")
      return
    }

    val readBufferSamples = max(config.frameLength, minBufferSize / BYTES_PER_SAMPLE)
    val recorderBufferBytes = max(minBufferSize * 2, readBufferSamples * BYTES_PER_SAMPLE * 2)

    try {
      val recorder = AudioRecord(
        MediaRecorder.AudioSource.VOICE_RECOGNITION,
        selectedSampleRate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        recorderBufferBytes,
      )

      if (recorder.state != AudioRecord.STATE_INITIALIZED) {
        recorder.release()
        synchronized(stateLock) {
          state = RecorderState.IDLE
        }
        promise.reject("audio_record_init_failed", "Microphone recorder could not be initialized.")
        return
      }

      activeRecorder = recorder
      Log.i(TAG, "start sampleRate=$selectedSampleRate frameLength=${config.frameLength} bufferSamples=$readBufferSamples")
      recorderThread = thread(
        name = "NativeVadRecorder",
        isDaemon = true,
      ) {
        runRecorder(recorder, selectedSampleRate, readBufferSamples, config)
      }

      synchronized(stateLock) {
        state = RecorderState.RECORDING
      }
      emitState("recording", null, selectedSampleRate)
      promise.resolve(null)
    } catch (error: Throwable) {
      synchronized(stateLock) {
        state = RecorderState.IDLE
      }
      promise.reject("audio_record_start_failed", error.message, error)
    }
  }

  @ReactMethod
  fun stop(options: ReadableMap?, promise: Promise) {
    val shouldCommit = options?.getBooleanOrDefault("commitPendingSpeech", true) ?: true
    val threadToJoin: Thread?

    synchronized(stateLock) {
      if (state == RecorderState.IDLE) {
        promise.resolve(null)
        return
      }

      commitOnStop = shouldCommit
      stopRequested = true
      state = RecorderState.STOPPING
      threadToJoin = recorderThread
    }

    try {
      activeRecorder?.stop()
    } catch (_: Throwable) {
    }

    thread {
      try {
        threadToJoin?.join(STOP_JOIN_TIMEOUT_MS)
        promise.resolve(null)
      } catch (error: Throwable) {
        promise.reject("audio_record_stop_failed", error.message, error)
      }
    }
  }

  @ReactMethod
  fun discardPendingSpeech(promise: Promise) {
    lastUtterancePath = null
    promise.resolve(null)
  }

  @ReactMethod
  fun getLastUtteranceFilePath(promise: Promise) {
    promise.resolve(lastUtterancePath)
  }

  private fun runRecorder(
    recorder: AudioRecord,
    sampleRate: Int,
    readBufferSamples: Int,
    activeConfig: RecorderConfig,
  ) {
    Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)

    val readBuffer = ShortArray(readBufferSamples)
    val preRoll = ArrayDeque<ShortArray>()
    var preRollSampleCount = 0
    val maxPreRollSamples = durationMsToSamples(activeConfig.preRollMs, sampleRate)
    val startupDiscardSamples = durationMsToSamples(activeConfig.startupDiscardMs, sampleRate)
    val silenceSamplesToFinalize = durationMsToSamples(activeConfig.silenceMs, sampleRate)
    val silenceKeepSamples = durationMsToSamples(activeConfig.silenceKeepMs, sampleRate)
    val utteranceSamples = ArrayList<Short>(sampleRate * 4)
    val previewChunkSamples = ArrayList<Short>(activeConfig.outputSampleRate / 5)
    val previewChunkTargetSamples = durationMsToSamples(PREVIEW_CHUNK_MS, activeConfig.outputSampleRate)
    var previewChunkSequence = 0
    var discardedStartupFrameCount = 0
    var totalReadSamples = 0L
    var noiseFloorDb: Double? = null
    var speechActive = false
    var silentSamples = 0
    var speechResumeFrameCount = 0
    var frameCount = 0
    var utteranceFrameCount = 0
    var utteranceStartedAtNanos = 0L
    var speechDetectedAtNanos = 0L
    var lastLevelEventNanos = 0L

    try {
      recorder.startRecording()

      while (!stopRequested) {
        val read = recorder.read(readBuffer, 0, readBuffer.size)
        val now = System.nanoTime()

        if (read <= 0) {
          continue
        }

        totalReadSamples += read.toLong()
        frameCount += 1

        if (totalReadSamples <= startupDiscardSamples) {
          discardedStartupFrameCount += 1
          continue
        }

        val frame = readBuffer.copyOf(read)
        val db = calculateRmsDb(frame, read)
        val threshold = max(activeConfig.voiceThresholdDb, (noiseFloorDb ?: db) + activeConfig.noiseFloorMarginDb)
        val isVoice = db >= threshold

        if (!isVoice && !speechActive && db.isFinite()) {
          noiseFloorDb = smoothNoiseFloor(noiseFloorDb, db)
        }

        if (now - lastLevelEventNanos >= activeConfig.levelEventIntervalMs * NANOS_PER_MS) {
          lastLevelEventNanos = now
          emitLevel(db, speechActive, frameCount)
        }

        fun appendPreRoll() {
          preRoll.addLast(frame)
          preRollSampleCount += read
          while (preRollSampleCount > maxPreRollSamples && preRoll.isNotEmpty()) {
            val overflow = preRollSampleCount - maxPreRollSamples
            val first = preRoll.removeFirst()
            if (first.size <= overflow) {
              preRollSampleCount -= first.size
            } else {
              val trimmed = first.copyOfRange(overflow, first.size)
              preRoll.addFirst(trimmed)
              preRollSampleCount -= overflow
            }
          }
        }

        if (isVoice) {
          if (!speechActive) {
            speechActive = true
            silentSamples = 0
            speechResumeFrameCount = 0
            utteranceSamples.clear()
            previewChunkSamples.clear()
            previewChunkSequence = 0
            utteranceFrameCount = 0
            speechDetectedAtNanos = now
            utteranceStartedAtNanos = now - samplesToNanos(preRollSampleCount + read, sampleRate)
            preRoll.forEach { samples -> samples.forEach { utteranceSamples.add(it) } }
            emitSpeechStarted(activeConfig.outputSampleRate)
            emitPreviewSamples(
              inputSamples = flattenShortArrays(preRoll),
              inputSampleRate = sampleRate,
              outputSampleRate = activeConfig.outputSampleRate,
              chunkTargetSamples = previewChunkTargetSamples,
              chunkSamples = previewChunkSamples,
              sequenceProvider = { previewChunkSequence++ },
              emitChunk = { samples, sequence -> emitAudioChunk(samples, activeConfig.outputSampleRate, sequence) },
            )
            emitState("speech", db, sampleRate)
          }

          frame.forEach { utteranceSamples.add(it) }
          emitPreviewSamples(
            inputSamples = frame,
            inputSampleRate = sampleRate,
            outputSampleRate = activeConfig.outputSampleRate,
            chunkTargetSamples = previewChunkTargetSamples,
            chunkSamples = previewChunkSamples,
            sequenceProvider = { previewChunkSequence++ },
            emitChunk = { samples, sequence -> emitAudioChunk(samples, activeConfig.outputSampleRate, sequence) },
          )
          utteranceFrameCount += 1
          if (silentSamples > 0) {
            speechResumeFrameCount += 1
            if (speechResumeFrameCount >= SPEECH_RESUME_FRAME_COUNT) {
              silentSamples = 0
              speechResumeFrameCount = 0
            }
          } else {
            speechResumeFrameCount = 0
          }
          appendPreRoll()
        } else {
          appendPreRoll()

          if (speechActive) {
            speechResumeFrameCount = 0
            frame.forEach { utteranceSamples.add(it) }
            emitPreviewSamples(
              inputSamples = frame,
              inputSampleRate = sampleRate,
              outputSampleRate = activeConfig.outputSampleRate,
              chunkTargetSamples = previewChunkTargetSamples,
              chunkSamples = previewChunkSamples,
              sequenceProvider = { previewChunkSequence++ },
              emitChunk = { samples, sequence -> emitAudioChunk(samples, activeConfig.outputSampleRate, sequence) },
            )
            utteranceFrameCount += 1
            silentSamples += read

            if (silentSamples >= silenceSamplesToFinalize) {
              flushPreviewSamples(
                chunkSamples = previewChunkSamples,
                outputSampleRate = activeConfig.outputSampleRate,
                sequenceProvider = { previewChunkSequence++ },
                emitChunk = { samples, sequence -> emitAudioChunk(samples, activeConfig.outputSampleRate, sequence) },
              )
              finalizeSpeech(
                inputSamples = utteranceSamples,
                inputSampleRate = sampleRate,
                outputSampleRate = activeConfig.outputSampleRate,
                startedAtNanos = utteranceStartedAtNanos,
                endedAtNanos = now,
                frameCount = utteranceFrameCount,
                frameLength = readBufferSamples,
                discardedStartupFrameCount = discardedStartupFrameCount,
                finalizationReason = "silence",
                trailingSamplesToTrim = max(0, silentSamples - silenceKeepSamples),
                debugArtifactsEnabled = activeConfig.debugArtifactsEnabled,
              )
              speechActive = false
              silentSamples = 0
              speechResumeFrameCount = 0
              utteranceSamples.clear()
              preRoll.clear()
              preRollSampleCount = 0
              emitState("recording", null, sampleRate)
            }
          }
        }

        if (speechActive && now - speechDetectedAtNanos >= activeConfig.maxUtteranceMs * NANOS_PER_MS) {
          flushPreviewSamples(
            chunkSamples = previewChunkSamples,
            outputSampleRate = activeConfig.outputSampleRate,
            sequenceProvider = { previewChunkSequence++ },
            emitChunk = { samples, sequence -> emitAudioChunk(samples, activeConfig.outputSampleRate, sequence) },
          )
          finalizeSpeech(
            inputSamples = utteranceSamples,
            inputSampleRate = sampleRate,
            outputSampleRate = activeConfig.outputSampleRate,
            startedAtNanos = utteranceStartedAtNanos,
            endedAtNanos = now,
            frameCount = utteranceFrameCount,
            frameLength = readBufferSamples,
            discardedStartupFrameCount = discardedStartupFrameCount,
            finalizationReason = "max_duration",
            trailingSamplesToTrim = 0,
            debugArtifactsEnabled = activeConfig.debugArtifactsEnabled,
          )
          speechActive = false
          silentSamples = 0
          speechResumeFrameCount = 0
          utteranceSamples.clear()
          preRoll.clear()
          preRollSampleCount = 0
          emitState("recording", null, sampleRate)
        }
      }

      if (speechActive && commitOnStop) {
        flushPreviewSamples(
          chunkSamples = previewChunkSamples,
          outputSampleRate = activeConfig.outputSampleRate,
          sequenceProvider = { previewChunkSequence++ },
          emitChunk = { samples, sequence -> emitAudioChunk(samples, activeConfig.outputSampleRate, sequence) },
        )
        finalizeSpeech(
          inputSamples = utteranceSamples,
          inputSampleRate = sampleRate,
          outputSampleRate = activeConfig.outputSampleRate,
          startedAtNanos = utteranceStartedAtNanos,
          endedAtNanos = System.nanoTime(),
          frameCount = utteranceFrameCount,
          frameLength = readBufferSamples,
          discardedStartupFrameCount = discardedStartupFrameCount,
          finalizationReason = "stop",
          trailingSamplesToTrim = 0,
          debugArtifactsEnabled = activeConfig.debugArtifactsEnabled,
        )
      }
    } catch (error: Throwable) {
      if (!stopRequested) {
        emitError("audio_record_runtime_error", error.message ?: "Microphone recorder failed.")
      }
    } finally {
      try {
        recorder.release()
      } catch (_: Throwable) {
      }
      synchronized(stateLock) {
        if (activeRecorder === recorder) {
          activeRecorder = null
        }
        state = RecorderState.IDLE
        recorderThread = null
        stopRequested = false
      }
      emitState("stopped", null, sampleRate)
    }
  }

  private fun finalizeSpeech(
    inputSamples: List<Short>,
    inputSampleRate: Int,
    outputSampleRate: Int,
    startedAtNanos: Long,
    endedAtNanos: Long,
    frameCount: Int,
    frameLength: Int,
    discardedStartupFrameCount: Int,
    finalizationReason: String,
    trailingSamplesToTrim: Int,
    debugArtifactsEnabled: Boolean,
  ) {
    val rawInput = inputSamples.toShortArray()
    val selectedInput = if (trailingSamplesToTrim > 0 && trailingSamplesToTrim < rawInput.size) {
      rawInput.copyOf(rawInput.size - trailingSamplesToTrim)
    } else {
      rawInput
    }
    if (selectedInput.isEmpty()) {
      return
    }

    val uploadSamples = resampleLinear(selectedInput, inputSampleRate, outputSampleRate)
    val captureId = UUID.randomUUID().toString()
    val captureDir = File(reactContext.cacheDir, "native-vad-captures/$captureId")
    captureDir.mkdirs()

    val uploadFile = File(captureDir, "02_native_encoded_upload.wav")
    writeWav(uploadFile, uploadSamples, outputSampleRate)

    val debugFiles = Arguments.createMap()
    debugFiles.putString("upload", uploadFile.absolutePath)

    if (debugArtifactsEnabled) {
      val rawFile = File(captureDir, "00_native_raw_input.wav")
      val selectedFile = File(captureDir, "01_native_vad_selected.wav")
      writeWav(rawFile, rawInput, inputSampleRate)
      writeWav(selectedFile, selectedInput, inputSampleRate)
      debugFiles.putString("rawInput", rawFile.absolutePath)
      debugFiles.putString("vadSelected", selectedFile.absolutePath)
    }

    val wallDurationMs = max(1.0, (endedAtNanos - startedAtNanos).toDouble() / NANOS_PER_MS)
    val captureDurationMs = selectedInput.size.toDouble() * 1000.0 / inputSampleRate.toDouble()
    val expectedSampleCount = wallDurationMs / 1000.0 * inputSampleRate
    val estimatedInputSampleRate = rawInput.size.toDouble() / (wallDurationMs / 1000.0)
    val configuredSampleRateRatio = rawInput.size.toDouble() / max(1.0, expectedSampleCount)
    val uploadDurationMs = uploadSamples.size.toDouble() * 1000.0 / outputSampleRate.toDouble()

    val metrics = Arguments.createMap()
    metrics.putInt("configuredSampleRate", inputSampleRate)
    metrics.putInt("effectiveInputSampleRate", inputSampleRate)
    metrics.putDouble("estimatedInputSampleRate", estimatedInputSampleRate)
    metrics.putInt("rawSampleCount", rawInput.size)
    metrics.putInt("vadSampleCount", selectedInput.size)
    metrics.putInt("uploadSampleRate", outputSampleRate)
    metrics.putInt("uploadSampleCount", uploadSamples.size)
    metrics.putDouble("expectedSampleCount", expectedSampleCount)
    metrics.putDouble("configuredSampleRateRatio", configuredSampleRateRatio)
    metrics.putDouble("wallDurationMs", wallDurationMs)
    metrics.putDouble("captureDurationMs", captureDurationMs)
    metrics.putDouble("uploadDurationMs", uploadDurationMs)
    metrics.putDouble("callbackFps", frameCount / max(0.001, wallDurationMs / 1000.0))
    metrics.putInt("frameCount", frameCount)
    metrics.putInt("frameLength", frameLength)
    metrics.putInt("discardedStartupFrameCount", discardedStartupFrameCount)
    metrics.putString("finalizationReason", finalizationReason)

    val traceFile = File(captureDir, "trace.json")
    traceFile.writeText(metricsToJson(metrics), Charsets.UTF_8)
    debugFiles.putString("trace", traceFile.absolutePath)

    lastUtterancePath = uploadFile.absolutePath

    Log.i(
      TAG,
      "finalized reason=$finalizationReason inputRate=$inputSampleRate uploadRate=$outputSampleRate " +
        "rawSamples=${rawInput.size} uploadSamples=${uploadSamples.size} " +
        "wallMs=${"%.1f".format(wallDurationMs)} ratio=${"%.3f".format(configuredSampleRateRatio)} " +
        "file=${uploadFile.absolutePath}",
    )

    val payload = Arguments.createMap()
    payload.putString("filePath", uploadFile.absolutePath)
    payload.putDouble("durationMs", uploadDurationMs)
    payload.putInt("sampleCount", uploadSamples.size)
    payload.putMap("metrics", metrics)
    payload.putMap("debugFiles", debugFiles)
    emitEvent(EVENT_SPEECH_FINALIZED, payload)
  }

  private fun parseConfig(options: ReadableMap?): RecorderConfig {
    if (options == null) {
      return RecorderConfig()
    }

    return RecorderConfig(
      outputSampleRate = options.getIntOrDefault("outputSampleRate", OUTPUT_SAMPLE_RATE),
      frameLength = options.getIntOrDefault("frameLength", DEFAULT_FRAME_LENGTH),
      voiceThresholdDb = options.getDoubleOrDefault("voiceThresholdDb", VOICE_THRESHOLD_DB),
      noiseFloorMarginDb = options.getDoubleOrDefault("noiseFloorMarginDb", NOISE_FLOOR_MARGIN_DB),
      preRollMs = options.getIntOrDefault("preRollMs", PRE_ROLL_MS),
      silenceMs = options.getIntOrDefault("silenceMs", SILENCE_MS),
      silenceKeepMs = options.getIntOrDefault("silenceKeepMs", SILENCE_KEEP_MS),
      maxUtteranceMs = options.getIntOrDefault("maxUtteranceMs", MAX_UTTERANCE_MS),
      startupDiscardMs = options.getIntOrDefault("startupDiscardMs", STARTUP_DISCARD_MS),
      levelEventIntervalMs = options.getIntOrDefault("levelEventIntervalMs", LEVEL_EVENT_INTERVAL_MS),
      debugArtifactsEnabled = options.getBooleanOrDefault("debugArtifactsEnabled", true),
    )
  }

  private fun hasRecordAudioPermission(): Boolean {
    return ContextCompat.checkSelfPermission(
      reactContext,
      Manifest.permission.RECORD_AUDIO,
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun selectSampleRate(): Int? {
    return SAMPLE_RATE_CANDIDATES.firstOrNull { sampleRate ->
      AudioRecord.getMinBufferSize(
        sampleRate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
      ) > 0
    }
  }

  private fun emitLevel(db: Double, speechActive: Boolean, frameCount: Int) {
    val payload = Arguments.createMap()
    payload.putDouble("db", db)
    payload.putBoolean("speechActive", speechActive)
    payload.putInt("frameCount", frameCount)
    emitEvent(EVENT_LEVEL, payload)
  }

  private fun emitSpeechStarted(outputSampleRate: Int) {
    val payload = Arguments.createMap()
    payload.putInt("sampleRate", outputSampleRate)
    payload.putInt("channelCount", 1)
    payload.putString("encoding", "PCM16LE")
    payload.putDouble("timestamp", System.currentTimeMillis().toDouble())
    emitEvent(EVENT_SPEECH_STARTED, payload)
  }

  private fun emitAudioChunk(samples: ShortArray, outputSampleRate: Int, sequence: Int) {
    if (samples.isEmpty()) {
      return
    }

    val payload = Arguments.createMap()
    payload.putInt("sequence", sequence)
    payload.putDouble("durationMs", samples.size.toDouble() * 1000.0 / outputSampleRate.toDouble())
    payload.putInt("sampleRate", outputSampleRate)
    payload.putInt("sampleCount", samples.size)
    payload.putString("encoding", "PCM16LE")
    payload.putString("pcmBase64", pcm16leToBase64(samples))
    emitEvent(EVENT_AUDIO_CHUNK, payload)
  }

  private fun emitState(nextState: String, db: Double?, sampleRate: Int) {
    val payload = Arguments.createMap()
    payload.putString("state", nextState)
    payload.putInt("sampleRate", sampleRate)
    if (db != null) {
      payload.putDouble("db", db)
    }
    emitEvent(EVENT_STATE, payload)
  }

  private fun emitError(code: String, message: String) {
    val payload = Arguments.createMap()
    payload.putString("code", code)
    payload.putString("message", message)
    emitEvent(EVENT_ERROR, payload)
  }

  private fun emitEvent(eventName: String, payload: Any) {
    if (!reactContext.hasActiveReactInstance()) {
      return
    }

    reactContext
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(eventName, payload)
  }

  private fun ReadableMap.getIntOrDefault(key: String, defaultValue: Int): Int {
    return if (hasKey(key) && !isNull(key)) getInt(key) else defaultValue
  }

  private fun ReadableMap.getDoubleOrDefault(key: String, defaultValue: Double): Double {
    return if (hasKey(key) && !isNull(key)) getDouble(key) else defaultValue
  }

  private fun ReadableMap.getBooleanOrDefault(key: String, defaultValue: Boolean): Boolean {
    return if (hasKey(key) && !isNull(key)) getBoolean(key) else defaultValue
  }

  companion object {
    private const val MODULE_NAME = "NativeVadRecorder"
    private const val TAG = "NativeVadRecorder"
    private const val EVENT_STATE = "NativeVadRecorderState"
    private const val EVENT_LEVEL = "NativeVadRecorderLevel"
    private const val EVENT_ERROR = "NativeVadRecorderError"
    private const val EVENT_SPEECH_STARTED = "NativeVadRecorderSpeechStarted"
    private const val EVENT_AUDIO_CHUNK = "NativeVadRecorderAudioChunk"
    private const val EVENT_SPEECH_FINALIZED = "NativeVadRecorderSpeechFinalized"
    private const val OUTPUT_SAMPLE_RATE = 16000
    private const val DEFAULT_FRAME_LENGTH = 1024
    private const val BYTES_PER_SAMPLE = 2
    private const val VOICE_THRESHOLD_DB = -40.0
    private const val NOISE_FLOOR_MARGIN_DB = 10.0
    private const val NOISE_FLOOR_RISE_ALPHA = 0.02
    private const val NOISE_FLOOR_FALL_ALPHA = 0.12
    private const val PRE_ROLL_MS = 500
    private const val SILENCE_MS = 2500
    private const val SILENCE_KEEP_MS = 450
    private const val STARTUP_DISCARD_MS = 200
    private const val LEVEL_EVENT_INTERVAL_MS = 250
    private const val MAX_UTTERANCE_MS = 15000
    private const val PREVIEW_CHUNK_MS = 100
    private const val SPEECH_RESUME_FRAME_COUNT = 3
    private const val STOP_JOIN_TIMEOUT_MS = 1500L
    private const val NANOS_PER_MS = 1_000_000.0
    private val SAMPLE_RATE_CANDIDATES = intArrayOf(48000, 44100, 32000, 16000)
  }
}

private fun calculateRmsDb(samples: ShortArray, length: Int): Double {
  if (length == 0) {
    return Double.NEGATIVE_INFINITY
  }

  var sumSquares = 0.0
  for (index in 0 until length) {
    val normalized = samples[index].toDouble() / 32768.0
    sumSquares += normalized * normalized
  }
  val rms = sqrt(sumSquares / length)
  return 20.0 * log10(max(rms, 1e-8))
}

private fun smoothNoiseFloor(previous: Double?, current: Double): Double {
  if (previous == null) {
    return current
  }

  val alpha = if (current > previous) 0.02 else 0.12
  return previous + (current - previous) * alpha
}

private fun durationMsToSamples(durationMs: Int, sampleRate: Int): Int {
  return ceil(sampleRate * durationMs / 1000.0).toInt()
}

private fun samplesToNanos(sampleCount: Int, sampleRate: Int): Long {
  return ((sampleCount.toDouble() / sampleRate.toDouble()) * 1_000_000_000.0).roundToInt().toLong()
}

private fun List<Short>.toShortArray(): ShortArray {
  val output = ShortArray(size)
  forEachIndexed { index, value -> output[index] = value }
  return output
}

private fun resampleLinear(input: ShortArray, inputRate: Int, outputRate: Int): ShortArray {
  if (input.isEmpty()) {
    return ShortArray(0)
  }

  if (inputRate == outputRate) {
    return input.copyOf()
  }

  val outputLength = max(1, (input.size.toLong() * outputRate / inputRate).toInt())
  val output = ShortArray(outputLength)
  val ratio = inputRate.toDouble() / outputRate.toDouble()

  for (index in output.indices) {
    val sourcePosition = index * ratio
    val leftIndex = sourcePosition.toInt().coerceIn(0, input.lastIndex)
    val rightIndex = min(leftIndex + 1, input.lastIndex)
    val fraction = sourcePosition - leftIndex
    val sample = input[leftIndex] * (1.0 - fraction) + input[rightIndex] * fraction
    output[index] = sample.roundToInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
  }

  return output
}

private fun emitPreviewSamples(
  inputSamples: ShortArray,
  inputSampleRate: Int,
  outputSampleRate: Int,
  chunkTargetSamples: Int,
  chunkSamples: MutableList<Short>,
  sequenceProvider: () -> Int,
  emitChunk: (ShortArray, Int) -> Unit,
) {
  if (inputSamples.isEmpty()) {
    return
  }

  val outputSamples = resampleLinear(inputSamples, inputSampleRate, outputSampleRate)
  outputSamples.forEach { sample -> chunkSamples.add(sample) }

  while (chunkSamples.size >= chunkTargetSamples) {
    val chunk = ShortArray(chunkTargetSamples)
    for (index in 0 until chunkTargetSamples) {
      chunk[index] = chunkSamples[index]
    }
    chunkSamples.subList(0, chunkTargetSamples).clear()
    emitChunk(chunk, sequenceProvider())
  }
}

private fun flushPreviewSamples(
  chunkSamples: MutableList<Short>,
  outputSampleRate: Int,
  sequenceProvider: () -> Int,
  emitChunk: (ShortArray, Int) -> Unit,
) {
  if (chunkSamples.isEmpty()) {
    return
  }

  val chunk = chunkSamples.toShortArray()
  chunkSamples.clear()
  emitChunk(chunk, sequenceProvider())
}

private fun flattenShortArrays(frames: Iterable<ShortArray>): ShortArray {
  val totalSize = frames.sumOf { it.size }
  val output = ShortArray(totalSize)
  var offset = 0

  frames.forEach { frame ->
    frame.copyInto(output, offset)
    offset += frame.size
  }

  return output
}

private fun pcm16leToBase64(samples: ShortArray): String {
  val sampleBuffer = ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
  samples.forEach { sample -> sampleBuffer.putShort(sample) }
  return Base64.encodeToString(sampleBuffer.array(), Base64.NO_WRAP)
}

private fun writeWav(file: File, samples: ShortArray, sampleRate: Int) {
  file.parentFile?.mkdirs()
  val dataSize = samples.size * 2
  val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)

  header.put("RIFF".toByteArray(Charsets.US_ASCII))
  header.putInt(36 + dataSize)
  header.put("WAVE".toByteArray(Charsets.US_ASCII))
  header.put("fmt ".toByteArray(Charsets.US_ASCII))
  header.putInt(16)
  header.putShort(1)
  header.putShort(1)
  header.putInt(sampleRate)
  header.putInt(sampleRate * 2)
  header.putShort(2)
  header.putShort(16)
  header.put("data".toByteArray(Charsets.US_ASCII))
  header.putInt(dataSize)

  BufferedOutputStream(FileOutputStream(file)).use { output ->
    output.write(header.array())
    val sampleBuffer = ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
    samples.forEach { sample -> sampleBuffer.putShort(sample) }
    output.write(sampleBuffer.array())
  }
}

private fun metricsToJson(metrics: com.facebook.react.bridge.WritableMap): String {
  val keys = metrics.keySetIterator()
  val entries = ArrayList<String>()

  while (keys.hasNextKey()) {
    val key = keys.nextKey()
    val value = when (metrics.getType(key)) {
      com.facebook.react.bridge.ReadableType.Boolean -> metrics.getBoolean(key).toString()
      com.facebook.react.bridge.ReadableType.Number -> metrics.getDouble(key).toString()
      com.facebook.react.bridge.ReadableType.String -> "\"${escapeJson(metrics.getString(key) ?: "")}\""
      else -> "null"
    }
    entries.add("\"${escapeJson(key)}\":$value")
  }

  return "{${entries.joinToString(",")}}"
}

private fun escapeJson(value: String): String {
  return value.replace("\\", "\\\\").replace("\"", "\\\"")
}
