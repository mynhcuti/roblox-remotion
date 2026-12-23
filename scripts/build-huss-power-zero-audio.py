import ctypes
import json
import math
import os
import re
from pathlib import Path

if os.name == "nt":
    try:
        import espeakng_loader
        from phonemizer.backend.espeak.wrapper import EspeakWrapper

        def _short_path(p: str) -> str:
            buf = ctypes.create_unicode_buffer(512)
            return buf.value if ctypes.windll.kernel32.GetShortPathNameW(p, buf, 512) else p

        _orig_data_path = espeakng_loader.get_data_path
        _orig_lib_path = espeakng_loader.get_library_path
        espeakng_loader.get_data_path = lambda: _short_path(_orig_data_path())
        espeakng_loader.get_library_path = lambda: _short_path(_orig_lib_path())
        os.environ.setdefault("ESPEAK_DATA_PATH", espeakng_loader.get_data_path())

        _ew_inst = None
        _ew_new = EspeakWrapper.__new__
        _ew_init = EspeakWrapper.__init__

        def _singleton_new(cls, *args, **kwargs):
            global _ew_inst
            if _ew_inst is None:
                _ew_inst = _ew_new(cls)
            return _ew_inst

        def _singleton_init(self, *args, **kwargs):
            if not getattr(self, "_kokoro_inited", False):
                _ew_init(self, *args, **kwargs)
                self._kokoro_inited = True

        EspeakWrapper.__new__ = _singleton_new
        EspeakWrapper.__init__ = _singleton_init
    except Exception:
        pass

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parent.parent
STORY_PATH = ROOT / "stories" / "huss-power-zero.json"
MODEL_PATH = ROOT / "models" / "kokoro-v1.0.onnx"
VOICES_PATH = ROOT / "models" / "voices-v1.0.bin"
OUT_WAV = ROOT / "public" / "audio" / "huss-power-zero.wav"
OUT_CUES_PUBLIC = ROOT / "public" / "audio" / "huss-power-zero-cues.json"
OUT_CUES_SRC = ROOT / "src" / "data" / "huss-power-zero-cues.json"

SR = 24000
FPS = 30

# Canonical single 3-knock motif rendered consistently across the entire film,
# varying ONLY acoustic distance, pipe resonance, and reverb!
def make_single_knock(sr: int = SR, pitch_scale: float = 1.0, metallic: float = 0.85, hardness: float = 1.0) -> np.ndarray:
    n = int(sr * 0.24)
    t = np.arange(n, dtype=np.float32) / sr
    rng = np.random.default_rng(108)
    noise = rng.standard_normal(n).astype(np.float32)
    f1 = 290.0 * pitch_scale
    f2 = 740.0 * pitch_scale
    f3 = 1320.0 * pitch_scale
    pipe = (
        np.sin(2 * np.pi * f1 * t) * 0.65 * np.exp(-t * 28.0)
        + np.sin(2 * np.pi * f2 * t) * 0.42 * np.exp(-t * 38.0) * metallic
        + np.sin(2 * np.pi * f3 * t) * 0.24 * np.exp(-t * 52.0) * metallic
    )
    wood = np.sin(2 * np.pi * 168.0 * pitch_scale * t) * 0.55 * np.exp(-t * 32.0) * (1.0 - metallic * 0.65)
    transient = noise * np.exp(-t * 140.0) * 0.55 * hardness
    return (pipe + wood + transient).astype(np.float32)


def add_simple_reverb(sig: np.ndarray, sr: int, taps: list[tuple[float, float]]) -> np.ndarray:
    extra = int(sr * (max(d for d, _ in taps) + 0.05))
    out = np.zeros(len(sig) + extra, dtype=np.float32)
    out[: len(sig)] += sig
    for delay_s, gain in taps:
        off = int(round(delay_s * sr))
        out[off : off + len(sig)] += sig * gain
    return out


def make_three_knocks(
    sr: int = SR,
    spacing_s: float = 0.29,
    pitch_scale: float = 1.0,
    metallic: float = 0.85,
    cutoff_hz: float | None = None,
    reverb_taps: list[tuple[float, float]] | None = None,
    gain: float = 0.52,
) -> np.ndarray:
    n = int(sr * (spacing_s * 3 + 0.45))
    out = np.zeros(n, dtype=np.float32)
    for i in range(3):
        k = make_single_knock(sr, pitch_scale * (1.0 - 0.025 * i), metallic, 1.0 if i < 2 else 1.15)
        off = int(round(i * spacing_s * sr))
        out[off : off + len(k)] += k * (0.94 if i == 1 else 1.0 if i == 0 else 1.12)
    if cutoff_hz:
        lp = butter(2, cutoff_hz / (sr / 2.0), btype="low", output="sos")
        out = sosfilt(lp, out).astype(np.float32)
    if reverb_taps:
        out = add_simple_reverb(out, sr, reverb_taps)
    peak = float(np.max(np.abs(out))) or 1.0
    return (out / peak * gain).astype(np.float32)


def synth_custom_sfx(kind: str, sr: int = SR) -> np.ndarray:
    rng = np.random.default_rng(77)

    if kind == "wire_snap":
        n = int(sr * 0.55)
        t = np.arange(n, dtype=np.float32) / sr
        snap = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 110.0) * 0.5
        twang = np.sin(2 * np.pi * (960 * np.exp(-t * 12) + 180) * t) * np.exp(-t * 24.0) * 0.35
        needle = np.sin(2 * np.pi * 240.0 * t) * np.exp(-np.maximum(0, t - 0.22) * 35.0) * (t >= 0.22) * 0.4
        return ((snap + twang + needle) * 0.65).astype(np.float32)

    if kind == "trapdoor_clunk":
        n = int(sr * 0.85)
        t = np.arange(n, dtype=np.float32) / sr
        f = np.linspace(125.0, 38.0, n, dtype=np.float32)
        boom = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 5.2) * 0.45
        metal = np.sin(2 * np.pi * 410 * t) * np.exp(-t * 22.0) * 0.18
        hiss = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 6.5) * 0.12
        return (boom + metal + hiss).astype(np.float32)

    if kind == "knock_pipe_far":
        return make_three_knocks(
            sr, spacing_s=0.31, pitch_scale=0.88, metallic=0.92, cutoff_hz=1150,
            reverb_taps=[(0.09, 0.42), (0.19, 0.26), (0.31, 0.14)], gain=0.48,
        )

    if kind == "knock_elevator":
        return make_three_knocks(
            sr, spacing_s=0.28, pitch_scale=1.02, metallic=0.82, cutoff_hz=2600,
            reverb_taps=[(0.06, 0.28), (0.14, 0.14)], gain=0.50,
        )

    if kind == "knock_chair":
        return make_three_knocks(
            sr, spacing_s=0.30, pitch_scale=0.92, metallic=0.9, cutoff_hz=1500,
            reverb_taps=[(0.08, 0.34), (0.18, 0.18)], gain=0.44,
        )

    if kind == "knock_shaft":
        return make_three_knocks(
            sr, spacing_s=0.27, pitch_scale=0.95, metallic=0.96, cutoff_hz=2200,
            reverb_taps=[(0.07, 0.38), (0.16, 0.24), (0.28, 0.15)], gain=0.56,
        )

    if kind == "knock_box_duet":
        # Dad knocks three times gently on the cardboard/newspaper box lid, Huss answers right back!
        dad = make_three_knocks(sr, spacing_s=0.27, pitch_scale=0.86, metallic=0.18, cutoff_hz=1900, gain=0.46)
        kid = make_three_knocks(sr, spacing_s=0.25, pitch_scale=1.08, metallic=0.16, cutoff_hz=2300, gain=0.44)
        gap = np.zeros(int(sr * 0.28), dtype=np.float32)
        return np.concatenate([dad, gap, kid])

    if kind == "winch_snap":
        n = int(sr * 1.1)
        t = np.arange(n, dtype=np.float32) / sr
        snap = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 65.0) * 0.65
        whip = np.sin(2 * np.pi * (1600 * np.exp(-t * 5.0) + 120) * t) * np.exp(-t * 7.5) * 0.35
        thud = np.sin(2 * np.pi * (95 * np.exp(-t * 4.0) + 32) * t) * np.exp(-t * 3.8) * 0.45
        return ((snap + whip + thud) * 0.55).astype(np.float32)

    if kind == "breaker_clunk":
        n = int(sr * 0.72)
        t = np.arange(n, dtype=np.float32) / sr
        clunk = np.sin(2 * np.pi * (180 * np.exp(-t * 14) + 55) * t) * np.exp(-t * 16.0) * 0.55
        power_down = np.sin(2 * np.pi * np.cumsum(np.linspace(380, 48, n)) / sr) * np.exp(-t * 2.4) * 0.24
        return (clunk + power_down).astype(np.float32)

    if kind == "power_drain":
        # Ascending surge through metal conduit + turbine spin-up + ocean wave splash!
        n = int(sr * 4.6)
        t = np.arange(n, dtype=np.float32) / sr
        f = np.linspace(110.0, 520.0, n, dtype=np.float32)
        surge = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.sin(np.minimum(1.0, t / 3.4) * math.pi) * 0.16
        turbine = np.sin(2 * np.pi * np.cumsum(np.linspace(45.0, 210.0, n)) / sr) * np.minimum(1.0, t / 2.2) * np.exp(-np.maximum(0, t - 3.0) * 1.4) * 0.22
        # Ocean splash hits around t = 3.55s
        splash_mask = (t >= 3.55).astype(np.float32)
        dt_s = np.maximum(0.0, t - 3.55)
        bp = butter(2, [320.0 / (sr / 2.0), 3400.0 / (sr / 2.0)], btype="band", output="sos")
        spray = sosfilt(bp, rng.standard_normal(n).astype(np.float32)).astype(np.float32)
        splash = splash_mask * spray * np.exp(-dt_s * 3.1) * 0.48
        return (surge + turbine + splash).astype(np.float32)

    return np.zeros(1, dtype=np.float32)


def generate_cinematic_bgm(total_samples: int, beats_map: dict[str, dict]) -> np.ndarray:
    """Warm golden tower -> cold workshop pulse -> urgent climb -> 0.5s silence before 'Dad.' -> tender dawn."""
    t_total = np.arange(total_samples, dtype=np.float32) / SR
    out = np.zeros(total_samples, dtype=np.float32)

    def pad_chord(freqs: list[float], t0: float, t1: float, amp: float):
        i0 = max(0, int(t0 * SR))
        i1 = min(total_samples, int(t1 * SR))
        if i1 <= i0:
            return
        lt = t_total[i0:i1] - t0
        dur = max(0.2, t1 - t0)
        fade = np.minimum(1.0, lt / min(0.8, dur * 0.25)) * np.minimum(1.0, (t1 - t_total[i0:i1]) / min(0.9, dur * 0.25))
        chord = sum(np.sin(2 * np.pi * f * lt) + 0.22 * np.sin(2 * np.pi * f * 2 * lt) for f in freqs) / len(freqs)
        out[i0:i1] += chord * fade * amp

    # Golden Tower opening (warm bright suspended chords)
    pad_chord([220.0, 277.18, 329.63], 0.0, 24.5, 0.026)
    # Workshop cold minor drone
    pad_chord([146.83, 174.61, 220.0], 24.5, 43.0, 0.028)
    # Discovery & montage playful pulse
    pad_chord([164.81, 246.94, 329.63], 43.0, 73.0, 0.028)
    # Tension rising (Sage reveals the chair)
    pad_chord([130.81, 155.56, 196.0], 73.0, 96.4, 0.030)

    # Climax rescue drive (after "Dad." silence)
    pad_chord([110.0, 164.81, 220.0, 261.63], 99.8, 142.0, 0.036)
    # Dawn tender resolution
    pad_chord([261.63, 329.63, 392.0, 493.88], 147.0, total_samples / SR - 2.3, 0.028)

    # Gentle rhythmic underscore tick during workshop discovery & rescue
    pulse_step = int(SR * 0.36)
    for pos in range(int(43.0 * SR), int(141.0 * SR), pulse_step):
        sec = pos / SR
        if 96.0 <= sec <= 99.6:
            continue
        end = min(total_samples, pos + int(SR * 0.14))
        lt = np.arange(end - pos, dtype=np.float32) / SR
        freq = 146.83 if sec < 103 else 110.0
        amp = 0.022 if sec < 103 else 0.032
        out[pos:end] += np.sin(2 * np.pi * freq * lt) * np.exp(-lt * 18.0) * amp

    # Mandatory 0.55s complete music silence right before Huss says "Dad."
    dad_bt = beats_map.get("b15_dad_realization")
    if dad_bt:
        s0 = max(0, int((dad_bt["startSec"] - 0.65) * SR))
        s1 = min(total_samples, int((dad_bt["startSec"] + 0.18) * SR))
        out[s0:s1] *= 0.0
        # Soft fade into silence
        f0 = max(0, s0 - int(0.15 * SR))
        if s0 > f0:
            out[f0:s0] *= np.linspace(1.0, 0.0, s0 - f0, dtype=np.float32)

    # Hard cut to black silence on final knock
    last_bt = beats_map.get("b30_final_knocks")
    if last_bt:
        cut_s = max(0, int((last_bt["startSec"] + 0.3) * SR))
        out[cut_s:] *= 0.0

    # Gentle overall low-pass so BGM never competes with speech
    lp = butter(2, 1600.0 / (SR / 2.0), btype="low", output="sos")
    return sosfilt(lp, out).astype(np.float32)


def trim_silence(samples: np.ndarray, threshold: float = 0.012, pad: int = 680) -> np.ndarray:
    idx = np.where(np.abs(samples) > threshold)[0]
    if len(idx) == 0:
        return samples
    return samples[max(0, int(idx[0]) - pad) : min(len(samples), int(idx[-1]) + pad)]


def pitch_and_speed_shift(samples: np.ndarray, factor: float) -> np.ndarray:
    up = 100
    down = int(round(100 * factor))
    return resample_poly(samples.astype(np.float64), up, down).astype(np.float32)


def split_caption_chunks(text: str) -> list[str]:
    words = text.replace("—", " ").split()
    chunks: list[str] = []
    i = 0
    while i < len(words):
        if i + 2 < len(words) and len(words[i]) + len(words[i + 1]) + len(words[i + 2]) <= 15:
            chunks.append(f"{words[i]} {words[i + 1]} {words[i + 2]}")
            i += 3
        elif i + 1 < len(words) and len(words[i]) + len(words[i + 1]) <= 15:
            chunks.append(f"{words[i]} {words[i + 1]}")
            i += 2
        else:
            chunks.append(words[i])
            i += 1
    return chunks


def energy_weighted_spans(audio: np.ndarray, chunks: list[str]) -> list[tuple[int, int]]:
    n = len(audio)
    if len(chunks) <= 1 or n < 64:
        return [(0, n)]
    weights = [max(2, len(re.sub(r"\s+", "", c))) for c in chunks]
    total_w = float(sum(weights))
    win = max(1, SR // 60)
    smooth = np.convolve(np.abs(audio), np.ones(win, dtype=np.float32) / win, mode="same")
    cum = np.cumsum(np.maximum(smooth - 0.015, 0.0) + 0.008)
    cum /= float(cum[-1]) if cum[-1] > 0 else 1.0
    spans = []
    acc = 0.0
    prev = 0
    for idx, w in enumerate(weights):
        acc += w
        end = n if idx == len(weights) - 1 else max(prev + SR // 15, min(n - 1, int(np.searchsorted(cum, acc / total_w))))
        spans.append((prev, end))
        prev = end
    return spans


def compute_speech_envelope(audio: np.ndarray, total_frames: int) -> list[float]:
    spf = SR / float(FPS)
    rms = np.zeros(total_frames, dtype=np.float32)
    for f in range(total_frames):
        s0 = int(round(f * spf))
        s1 = min(len(audio), max(s0 + 1, int(round((f + 1) * spf))))
        if s0 < len(audio):
            seg = audio[s0:s1]
            rms[f] = float(np.sqrt(np.mean(seg * seg)))
    spoken = rms[rms > 0.015]
    ref = max(0.04, float(np.percentile(spoken, 92)) if len(spoken) > 4 else (float(np.max(rms)) or 1.0))
    norm = np.clip((rms - 0.012) / ref, 0.0, 1.0)
    out = np.copy(norm)
    for f in range(1, total_frames - 1):
        out[f] = 0.25 * norm[f - 1] + 0.5 * norm[f] + 0.25 * norm[f + 1]
    return [round(float(v), 2) for v in out]


def normalize_lufs(audio: np.ndarray, target_lufs: float = -14.0) -> np.ndarray:
    active = audio[np.abs(audio) > 0.006]
    rms = float(np.sqrt(np.mean(active * active))) if len(active) > 256 else float(np.sqrt(np.mean(audio * audio)))
    if rms < 1e-6:
        return audio
    gain_db = max(-9.0, min(12.0, target_lufs - (20.0 * math.log10(rms) - 0.691)))
    boosted = (audio * (10.0 ** (gain_db / 20.0))).astype(np.float32)
    peak = float(np.max(np.abs(boosted)))
    if peak > 0.90:
        boosted = (np.tanh(boosted * 1.05) / np.tanh(1.05) * 0.90).astype(np.float32)
    return boosted


def main():
    cfg = json.loads(STORY_PATH.read_text(encoding="utf-8"))
    beats = cfg["beats"]
    profiles = cfg["voiceProfiles"]
    duration_sec = float(cfg["targetSeconds"])
    total_samples = int(round(duration_sec * SR))

    print(f"Loading Kokoro ONNX for huss-power-zero (natural preset, target={duration_sec}s)...")
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))

    tag_profiles = {
        "calm": (0.94, 0.99, 0.88),
        "quiet": (0.92, 0.97, 0.82),
        "whisper": (0.89, 0.95, 0.72),
        "softly": (0.92, 0.98, 0.84),
        "slowly": (0.86, 0.95, 0.90),
        "shouting": (1.06, 1.05, 1.06),
        "flatly": (0.96, 0.96, 0.90),
        "cold": (0.91, 0.94, 0.88),
    }

    voice_track = np.zeros(total_samples, dtype=np.float32)
    beat_timings = []
    captions = []
    sfx_events = []
    cursor = 0

    for beat in beats:
        speaker = beat.get("speaker", "narrator")
        prof = profiles.get(speaker, profiles["narrator"])
        target_s = int(round(float(beat["targetSec"]) * SR))
        start_s = max(cursor, target_s)
        raw_text = (beat.get("text") or "").strip()
        clean_text = re.sub(r"\s+", " ", re.sub(r"\[[^\]]+\]", " ", raw_text)).strip()

        if not clean_text:
            seg = np.zeros(int(round(SR * float(beat.get("durationSec", 1.5)))), dtype=np.float32)
        else:
            tokens = re.split(r"(\[[^\]]+\])", raw_text)
            cur_spd, cur_pit, cur_gain = 1.0, 1.0, 1.0
            parts = []
            for tok in tokens:
                tok = tok.strip()
                if not tok:
                    continue
                if tok.startswith("[") and tok.endswith("]"):
                    inner = tok[1:-1].strip().lower()
                    if inner.startswith("pause"):
                        p = float(inner.split(":", 1)[1]) if ":" in inner else 0.3
                        parts.append(np.zeros(int(round(SR * p)), dtype=np.float32))
                    elif inner in tag_profiles:
                        cur_spd, cur_pit, cur_gain = tag_profiles[inner]
                    continue
                raw, sr_out = kokoro.create(
                    tok,
                    voice=prof["voice"],
                    speed=max(0.6, min(1.4, float(prof["baseSpeed"]) * cur_spd)),
                    lang="en-us",
                )
                assert sr_out == SR
                trimmed = trim_silence(raw)
                shifted = pitch_and_speed_shift(trimmed, float(prof["pitchFactor"]) * cur_pit)
                pk = float(np.max(np.abs(shifted))) or 1.0
                shifted = (shifted / pk) * (0.88 * cur_gain)
                if parts and float(np.max(np.abs(parts[-1]))) > 1e-4:
                    parts.append(np.zeros(int(round(SR * 0.04)), dtype=np.float32))
                parts.append(shifted)
            seg = np.concatenate(parts) if parts else np.zeros(int(SR * 0.3), dtype=np.float32)

        end_s = min(total_samples, start_s + len(seg))
        actual_len = end_s - start_s
        if actual_len > 0:
            voice_track[start_s:end_s] += seg[:actual_len]

        bt = {
            "id": beat["id"],
            "scene": beat.get("scene", "main"),
            "speaker": speaker,
            "text": clean_text,
            "startFrame": int(round((start_s / SR) * FPS)),
            "endFrame": int(round((end_s / SR) * FPS)),
            "startSec": round(start_s / SR, 3),
            "endSec": round(end_s / SR, 3),
        }
        beat_timings.append(bt)
        if end_s - start_s < len(seg):
            print(f"WARN: beat {beat['id']} clipped at targetSeconds!")
        if start_s > target_s + int(0.15 * SR):
            print(f"WARN: beat {beat['id']} pushed +{(start_s - target_s)/SR:.2f}s past targetSec {beat['targetSec']}")

        if beat.get("sfx"):
            sfx_off = int(round(float(beat.get("sfxDelaySec", 0.0)) * SR))
            sfx_events.append((max(0, start_s + sfx_off), beat["sfx"]))

        if clean_text:
            chunks = split_caption_chunks(clean_text)
            spans = energy_weighted_spans(seg[:actual_len], chunks)
            for chunk, (s0, s1) in zip(chunks, spans):
                cf0 = int(round(((start_s + s0) / SR) * FPS))
                cf1 = max(cf0 + 2, int(round(((start_s + s1) / SR) * FPS)))
                captions.append({
                    "text": chunk,
                    "startFrame": cf0,
                    "endFrame": cf1,
                    "highlight": False,
                    "speaker": speaker,
                })
        cursor = end_s + int(SR * 0.08)

    beats_map = {b["id"]: b for b in beat_timings}
    # Use real actual end time (clamped within 168..179s max)
    final_end_sec = min(179.0, max(168.0, beat_timings[-1]["endSec"] + 0.55))
    final_samples = int(round(final_end_sec * SR))
    if len(voice_track) < final_samples:
        voice_track = np.pad(voice_track, (0, final_samples - len(voice_track)))
    else:
        voice_track = voice_track[:final_samples]
    bgm = generate_cinematic_bgm(final_samples, beats_map)
    mix = voice_track + bgm

    for s_pos, s_kind in sfx_events:
        sfx = synth_custom_sfx(s_kind, SR)
        end = min(final_samples, s_pos + len(sfx))
        if end > s_pos:
            mix[s_pos:end] += sfx[: end - s_pos]

    # Cut final audio cleanly on the last knock tail for the hard cut to black
    mix = normalize_lufs(mix, -14.0)
    fade_n = int(SR * 0.04)
    mix[-fade_n:] *= np.linspace(1.0, 0.0, fade_n, dtype=np.float32)

    OUT_WAV.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(OUT_WAV), mix, SR, subtype="PCM_16")

    total_frames = int(math.ceil(final_end_sec * FPS))
    cues = {
        "fps": FPS,
        "sampleRate": SR,
        "durationInSeconds": round(final_end_sec, 3),
        "durationInFrames": total_frames,
        "preset": "natural",
        "voice": "am_adam",
        "baseSpeed": 1.0,
        "pitchSpeedFactor": 1.1,
        "timingMode": "energy_weighted_estimated",
        "timingNote": "Caption cue timings track vocal energy density within each beat. speechEnvelope provides 30fps normalized RMS for lip-sync.",
        "speechEnvelope": compute_speech_envelope(voice_track, total_frames),
        "beatTimings": beat_timings,
        "captions": captions,
    }
    OUT_CUES_PUBLIC.write_text(json.dumps(cues, indent=2), encoding="utf-8")
    OUT_CUES_SRC.parent.mkdir(parents=True, exist_ok=True)
    OUT_CUES_SRC.write_text(json.dumps(cues, indent=2), encoding="utf-8")

    print(f"Generated {OUT_WAV} ({final_end_sec:.2f}s = {total_frames} frames @ {FPS}fps)")
    print(f"Beats: {len(beat_timings)}, Captions: {len(captions)}")
    for b in beat_timings:
        print(f"  {b['id']:22s} [{b['speaker']:8s}] {b['startSec']:6.2f}s -> {b['endSec']:6.2f}s  (f{b['startFrame']}-{b['endFrame']})")


if __name__ == "__main__":
    main()
