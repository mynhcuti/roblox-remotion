import ctypes
import json
import math
import os
import re
import shutil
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
STORY_PATH = ROOT / "stories" / "hundred-footsteps.json"
PUB_STORY_PATH = ROOT / "public" / "stories" / "hundred-footsteps.json"
MODEL_PATH = ROOT / "models" / "kokoro-v1.0.onnx"
VOICES_PATH = ROOT / "models" / "voices-v1.0.bin"
OUT_WAV = ROOT / "public" / "audio" / "hundred-footsteps.wav"
OUT_CUES_PUB = ROOT / "public" / "audio" / "hundred-footsteps-cues.json"
OUT_CUES_SRC = ROOT / "src" / "data" / "hundred-footsteps-cues.json"

SR = 24000
FPS = 30


def trim_silence(samples: np.ndarray, threshold: float = 0.012, pad: int = 560) -> np.ndarray:
    idx = np.where(np.abs(samples) > threshold)[0]
    if len(idx) == 0:
        return samples
    return samples[max(0, int(idx[0]) - pad) : min(len(samples), int(idx[-1]) + pad)]


def pitch_and_speed_shift(samples: np.ndarray, factor: float) -> np.ndarray:
    return resample_poly(samples.astype(np.float64), 100, int(round(100 * factor))).astype(np.float32)


def synth_sfx(kind: str, sr: int = SR) -> np.ndarray:
    rng = np.random.default_rng(101)
    if kind == "freeze_clunk":
        n = int(sr * 0.48)
        t = np.arange(n, dtype=np.float32) / sr
        thud = np.sin(2 * np.pi * (145 * np.exp(-t * 15) + 48) * t) * np.exp(-t * 11.5) * 0.58
        ice = np.sin(2 * np.pi * 1720 * t) * np.exp(-t * 26.0) * 0.24 + rng.standard_normal(n).astype(np.float32) * np.exp(-t * 48) * 0.18
        return ((thud + ice) * 0.65).astype(np.float32)
    if kind == "chair_roll":
        n = int(sr * 1.15)
        t = np.arange(n, dtype=np.float32) / sr
        noise = rng.standard_normal(n).astype(np.float32)
        bp = butter(2, [300 / (sr / 2), 1550 / (sr / 2)], btype="band", output="sos")
        roll = sosfilt(bp, noise).astype(np.float32)
        env = np.sin(np.pi * t / 1.15)
        return (roll * env * 0.24).astype(np.float32)
    if kind == "jump_boing":
        n = int(sr * 0.52)
        t = np.arange(n, dtype=np.float32) / sr
        f = 190 + 380 * (t / 0.52) ** 0.7
        sig = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 5.2) * 0.34
        return sig.astype(np.float32)
    if kind == "warn_beep":
        n = int(sr * 0.42)
        t = np.arange(n, dtype=np.float32) / sr
        pulse = ((t < 0.14) | ((t > 0.22) & (t < 0.36))).astype(np.float32)
        sig = np.sin(2 * np.pi * 980 * t) * pulse * 0.24
        return sig.astype(np.float32)
    if kind == "truck_horn":
        n = int(sr * 1.1)
        t = np.arange(n, dtype=np.float32) / sr
        horn = np.sin(2 * np.pi * 182 * t) + 0.75 * np.sin(2 * np.pi * 229 * t)
        horn = np.tanh(horn * 2.1) * np.minimum(1, t / 0.04) * np.minimum(1, (1.1 - t) / 0.16)
        return (horn * 0.26).astype(np.float32)
    if kind == "brake_screech":
        n = int(sr * 1.25)
        t = np.arange(n, dtype=np.float32) / sr
        f = np.linspace(1540, 890, n)
        screech = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 1.7) * 0.18
        thud = np.sin(2 * np.pi * (110 * np.exp(-t * 12) + 42) * t) * np.exp(-t * 9.0) * 0.36
        hiss = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 2.0) * 0.13
        return (screech + thud + hiss).astype(np.float32)
    if kind == "dawn_chime":
        n = int(sr * 2.3)
        t = np.arange(n, dtype=np.float32) / sr
        notes = [392.0, 493.88, 587.33, 783.99]
        sig = sum(
            np.sin(2 * np.pi * f * t) * np.exp(-np.maximum(0, t - i * 0.14) * 2.3) * (t >= i * 0.14)
            for i, f in enumerate(notes)
        ) / 4
        return (sig * 0.30).astype(np.float32)
    return np.zeros(1, dtype=np.float32)


def generate_bgm(total_samples: int, beats_map: dict[str, dict]) -> np.ndarray:
    t = np.arange(total_samples, dtype=np.float32) / SR
    out = np.zeros(total_samples, dtype=np.float32)

    def chord(freqs, t0, t1, amp):
        i0, i1 = max(0, int(t0 * SR)), min(total_samples, int(t1 * SR))
        if i1 <= i0:
            return
        lt = t[i0:i1] - t0
        dur = max(0.2, t1 - t0)
        fade = np.minimum(1, lt / min(0.5, dur * 0.25)) * np.minimum(1, (t1 - t[i0:i1]) / min(0.6, dur * 0.25))
        out[i0:i1] += (sum(np.sin(2 * np.pi * f * lt) for f in freqs) / len(freqs)) * fade * amp

    climax_t = beats_map.get("b06_avenue_freeze", {}).get("startSec", 22.0)
    twist_t = beats_map.get("b12_crawl_reveal", {}).get("startSec", 40.0)
    truth_t = beats_map.get("b13_heel_truth", {}).get("startSec", 45.0)
    dawn_t = beats_map.get("b14_dawn_mom", {}).get("startSec", 51.0)

    # Playful rhythmic worldbuilding -> urgent minor pulse -> silence on heel truth -> warm sunrise swell
    chord([261.63, 329.63, 392.0], 0.0, climax_t, 0.024)
    chord([196.0, 233.08, 293.66], climax_t, twist_t, 0.034)
    chord([220.0, 261.63, 329.63], twist_t, truth_t - 0.35, 0.022)
    chord([261.63, 329.63, 392.0, 493.88], dawn_t, total_samples / SR, 0.032)

    lp = butter(2, 1450 / (SR / 2), btype="low", output="sos")
    return sosfilt(lp, out).astype(np.float32)


def split_chunks(text: str) -> list[str]:
    words = text.replace("—", " ").split()
    out, i = [], 0
    while i < len(words):
        if i + 1 < len(words) and len(words[i]) + len(words[i + 1]) <= 13:
            out.append(f"{words[i]} {words[i + 1]}")
            i += 2
        else:
            out.append(words[i])
            i += 1
    return out


def energy_spans(audio: np.ndarray, chunks: list[str]) -> list[tuple[int, int]]:
    n = len(audio)
    if len(chunks) <= 1 or n < 64:
        return [(0, n)]
    weights = [max(2, len(re.sub(r"\s+", "", c))) for c in chunks]
    tot = float(sum(weights))
    smooth = np.convolve(np.abs(audio), np.ones(SR // 60, dtype=np.float32) / (SR // 60), mode="same")
    cum = np.cumsum(np.maximum(smooth - 0.015, 0.0) + 0.008)
    cum /= float(cum[-1]) if cum[-1] > 0 else 1.0
    spans, acc, prev = [], 0.0, 0
    for idx, w in enumerate(weights):
        acc += w
        end = n if idx == len(weights) - 1 else max(prev + SR // 15, min(n - 1, int(np.searchsorted(cum, acc / tot))))
        spans.append((prev, end))
        prev = end
    return spans


def compute_env(audio: np.ndarray, total_frames: int) -> list[float]:
    spf = SR / float(FPS)
    rms = np.zeros(total_frames, dtype=np.float32)
    for f in range(total_frames):
        s0, s1 = int(round(f * spf)), min(len(audio), max(int(round(f * spf)) + 1, int(round((f + 1) * spf))))
        if s0 < len(audio):
            rms[f] = float(np.sqrt(np.mean(audio[s0:s1] ** 2)))
    spoken = rms[rms > 0.015]
    ref = max(0.04, float(np.percentile(spoken, 92)) if len(spoken) > 4 else 1.0)
    norm = np.clip((rms - 0.012) / ref, 0.0, 1.0)
    out = np.copy(norm)
    for f in range(1, total_frames - 1):
        out[f] = 0.25 * norm[f - 1] + 0.5 * norm[f] + 0.25 * norm[f + 1]
    return [round(float(v), 2) for v in out]


def main():
    PUB_STORY_PATH.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(STORY_PATH, PUB_STORY_PATH)

    cfg = json.loads(STORY_PATH.read_text(encoding="utf-8"))
    beats = cfg["beats"]
    profiles = cfg["voiceProfiles"]
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))

    tags = {
        "softly": (0.95, 0.99, 0.88),
        "quiet": (0.92, 0.97, 0.85),
        "slowly": (0.90, 0.97, 0.90),
        "calm": (0.95, 0.98, 0.92),
        "shouting": (1.07, 1.05, 1.06),
    }

    voice_track = np.zeros(int(SR * 75), dtype=np.float32)
    timings, captions, sfx_events = [], [], []
    cursor = int(round(0.18 * SR))

    for beat in beats:
        sp = beat.get("speaker", "huss")
        prof = profiles.get(sp, profiles["huss"])
        target_s = beat.get("targetSec")
        start = max(cursor, int(round(float(target_s) * SR))) if target_s is not None else cursor
        raw_txt = (beat.get("text") or "").strip()
        clean_txt = re.sub(r"\s+", " ", re.sub(r"\[[^\]]+\]", " ", raw_txt)).strip()
        parts = []
        spd, pit, gain = 1.0, 1.0, 1.0
        for tok in re.split(r"(\[[^\]]+\])", raw_txt):
            tok = tok.strip()
            if not tok:
                continue
            if tok.startswith("[") and tok.endswith("]"):
                inner = tok[1:-1].strip().lower()
                if inner.startswith("pause"):
                    p = float(inner.split(":", 1)[1]) if ":" in inner else 0.25
                    parts.append(np.zeros(int(round(SR * p)), dtype=np.float32))
                elif inner in tags:
                    spd, pit, gain = tags[inner]
                continue
            raw, sr_out = kokoro.create(tok, voice=prof["voice"], speed=float(prof["baseSpeed"]) * spd, lang="en-us")
            assert sr_out == SR
            seg_p = pitch_and_speed_shift(trim_silence(raw), float(prof["pitchFactor"]) * pit)
            pk = float(np.max(np.abs(seg_p))) or 1.0
            parts.append((seg_p / pk) * (0.90 * gain))
        seg = np.concatenate(parts) if parts else np.zeros(SR // 3, dtype=np.float32)
        end = min(len(voice_track), start + len(seg))
        voice_track[start:end] += seg[: end - start]

        timings.append({
            "id": beat["id"], "scene": beat["scene"], "speaker": sp, "text": clean_txt,
            "startFrame": int(round(start / SR * FPS)), "endFrame": int(round(end / SR * FPS)),
            "startSec": round(start / SR, 3), "endSec": round(end / SR, 3),
        })
        if beat.get("sfx"):
            sfx_events.append((max(0, start + int(round(float(beat.get("sfxDelaySec", 0)) * SR))), beat["sfx"]))

        chunks = split_chunks(clean_txt)
        for c, (s0, s1) in zip(chunks, energy_spans(seg[: end - start], chunks)):
            cf0 = int(round((start + s0) / SR * FPS))
            cf1 = max(cf0 + 2, int(round((start + s1) / SR * FPS)))
            clean_a = re.sub(r"[^A-Za-z]", "", c)
            captions.append({
                "text": c, "startFrame": cf0, "endFrame": cf1,
                "highlight": len(clean_a) >= 3 and clean_a.isupper(), "speaker": sp,
            })
        gap = float(beat.get("gapAfterSec", 0.20))
        cursor = end + int(round(SR * gap))

    final_sec = round(timings[-1]["endSec"] + 0.65, 3)
    final_n = int(round(final_sec * SR))
    voice_track = voice_track[:final_n]
    mix = voice_track + generate_bgm(final_n, {b["id"]: b for b in timings})
    for pos, kind in sfx_events:
        s = synth_sfx(kind, SR)
        e = min(final_n, pos + len(s))
        if e > pos:
            mix[pos:e] += s[: e - pos]

    active = mix[np.abs(mix) > 0.006]
    rms = float(np.sqrt(np.mean(active ** 2))) if len(active) > 256 else 0.1
    gain_db = max(-9.0, min(12.0, -14.0 - (20 * math.log10(rms) - 0.691)))
    mix = (mix * (10 ** (gain_db / 20))).astype(np.float32)
    pk = float(np.max(np.abs(mix)))
    if pk > 0.9:
        mix = (np.tanh(mix * 1.05) / np.tanh(1.05) * 0.9).astype(np.float32)

    OUT_WAV.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(OUT_WAV), mix, SR, subtype="PCM_16")
    total_f = int(math.ceil(final_sec * FPS))
    cues = {
        "fps": FPS, "sampleRate": SR, "durationInSeconds": round(final_sec, 3), "durationInFrames": total_f,
        "preset": "natural", "voice": "am_adam", "baseSpeed": 1.07, "pitchSpeedFactor": 1.14,
        "timingMode": "energy_weighted_estimated",
        "speechEnvelope": compute_env(voice_track, total_f),
        "beatTimings": timings, "captions": captions,
    }
    OUT_CUES_PUB.write_text(json.dumps(cues, indent=2), encoding="utf-8")
    OUT_CUES_SRC.write_text(json.dumps(cues, indent=2), encoding="utf-8")
    print(f"Generated {OUT_WAV} ({final_sec:.2f}s = {total_f} frames)")
    for b in timings:
        print(f"  {b['id']:22s} [{b['speaker']:10s}] {b['startSec']:5.2f}s -> {b['endSec']:5.2f}s (f{b['startFrame']}-{b['endFrame']})")


if __name__ == "__main__":
    main()
