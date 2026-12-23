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
STORY_PATH = ROOT / "stories" / "sneeze-body-swap.json"
PUB_STORY_PATH = ROOT / "public" / "stories" / "sneeze-body-swap.json"
MODEL_PATH = ROOT / "models" / "kokoro-v1.0.onnx"
VOICES_PATH = ROOT / "models" / "voices-v1.0.bin"
OUT_WAV = ROOT / "public" / "audio" / "sneeze-body-swap.wav"
OUT_CUES_PUB = ROOT / "public" / "audio" / "sneeze-body-swap-cues.json"
OUT_CUES_SRC = ROOT / "src" / "data" / "sneeze-body-swap-cues.json"

SR = 24000
FPS = 30

# Signature Adam 1.35 helium voice requested by user
VOICE_NAME = "am_adam"
BASE_SPEED = 1.02
PITCH_FACTOR = 1.35


def trim_silence(samples: np.ndarray, threshold: float = 0.012, pad: int = 560) -> np.ndarray:
    idx = np.where(np.abs(samples) > threshold)[0]
    if len(idx) == 0:
        return samples
    return samples[max(0, int(idx[0]) - pad) : min(len(samples), int(idx[-1]) + pad)]


def pitch_and_speed_shift(samples: np.ndarray, factor: float) -> np.ndarray:
    return resample_poly(samples.astype(np.float64), 100, int(round(100 * factor))).astype(np.float32)


def synth_sfx(kind: str, sr: int = SR) -> np.ndarray:
    rng = np.random.default_rng(202)
    if kind == "sneeze_zap":
        n = int(sr * 0.56)
        t = np.arange(n, dtype=np.float32) / sr
        sweep = np.sin(2 * np.pi * np.cumsum(np.linspace(260, 1850, n)) / sr) * np.exp(-t * 7.5) * 0.34
        zap = np.sin(2 * np.pi * 920 * t + 7 * np.sin(2 * np.pi * 55 * t)) * np.exp(-t * 9.0) * 0.28
        thump = np.sin(2 * np.pi * (150 * np.exp(-t * 14) + 52) * t) * np.exp(-t * 10.5) * 0.45
        spark = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 28.0) * 0.20
        return ((sweep + zap + thump + spark) * 0.72).astype(np.float32)
    if kind == "desk_scramble":
        n = int(sr * 0.72)
        t = np.arange(n, dtype=np.float32) / sr
        thud1 = np.sin(2 * np.pi * 115 * t) * np.exp(-t * 18.0) * 0.35
        thud2 = np.sin(2 * np.pi * 145 * np.maximum(0, t - 0.18)) * np.exp(-np.maximum(0, t - 0.18) * 16.0) * (t >= 0.18) * 0.32
        rustle = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 5.0) * 0.12
        return (thud1 + thud2 + rustle).astype(np.float32)
    if kind == "siren_short":
        n = int(sr * 1.1)
        t = np.arange(n, dtype=np.float32) / sr
        freq = 680 + 260 * np.sin(2 * np.pi * 3.2 * t)
        siren = np.tanh(np.sin(2 * np.pi * np.cumsum(freq) / sr) * 1.6) * np.exp(-t * 1.4) * 0.22
        return siren.astype(np.float32)
    if kind == "alarm_siren":
        n = int(sr * 1.45)
        t = np.arange(n, dtype=np.float32) / sr
        pulse = 0.5 + 0.5 * np.sin(2 * np.pi * 4.5 * t)
        sig = (np.sin(2 * np.pi * 840 * t) + 0.5 * np.sin(2 * np.pi * 1260 * t)) * pulse * np.exp(-t * 0.9)
        return (sig * 0.18).astype(np.float32)
    if kind == "gas_hiss":
        n = int(sr * 1.35)
        t = np.arange(n, dtype=np.float32) / sr
        noise = rng.standard_normal(n).astype(np.float32)
        bp = butter(2, [900 / (sr / 2), 4200 / (sr / 2)], btype="band", output="sos")
        hiss = sosfilt(bp, noise).astype(np.float32)
        env = np.minimum(1.0, t / 0.12) * np.exp(-t * 1.3)
        return (hiss * env * 0.28).astype(np.float32)
    if kind == "vault_slam":
        n = int(sr * 0.65)
        t = np.arange(n, dtype=np.float32) / sr
        boom = np.sin(2 * np.pi * (120 * np.exp(-t * 16) + 38) * t) * np.exp(-t * 7.5) * 0.62
        clang = np.sin(2 * np.pi * 620 * t) * np.exp(-t * 22.0) * 0.24
        return (boom + clang).astype(np.float32)
    if kind == "scan_reveal":
        n = int(sr * 0.85)
        t = np.arange(n, dtype=np.float32) / sr
        notes = [523.25, 659.25, 783.99, 1046.5]
        sig = sum(
            np.sin(2 * np.pi * f * t) * np.exp(-np.maximum(0, t - i * 0.08) * 6.0) * (t >= i * 0.08)
            for i, f in enumerate(notes)
        ) / 4
        return (sig * 0.24).astype(np.float32)
    if kind == "warn_beep":
        n = int(sr * 0.44)
        t = np.arange(n, dtype=np.float32) / sr
        pulse = ((t < 0.14) | ((t > 0.22) & (t < 0.36))).astype(np.float32)
        return (np.sin(2 * np.pi * 1040 * t) * pulse * 0.24).astype(np.float32)
    if kind == "cliffhanger_cut":
        # Rising electric soul-charge whine that cuts HARD into a sub-bass thump!
        n = int(sr * 0.36)
        t = np.arange(n, dtype=np.float32) / sr
        riser = np.sin(2 * np.pi * np.cumsum(np.linspace(340, 2100, n)) / sr) * (t / 0.36) ** 1.5 * 0.42
        hit = np.sin(2 * np.pi * 58 * np.maximum(0, t - 0.22)) * np.exp(-np.maximum(0, t - 0.22) * 26.0) * (t >= 0.22) * 0.68
        return (riser + hit).astype(np.float32)
    return np.zeros(1, dtype=np.float32)


def generate_bgm(total_samples: int, beats_map: dict[str, dict]) -> np.ndarray:
    t = np.arange(total_samples, dtype=np.float32) / SR
    out = np.zeros(total_samples, dtype=np.float32)

    def chord(freqs, t0, t1, amp, rate=2.4):
        i0, i1 = max(0, int(t0 * SR)), min(total_samples, int(t1 * SR))
        if i1 <= i0:
            return
        lt = t[i0:i1] - t0
        dur = max(0.2, t1 - t0)
        fade = np.minimum(1, lt / min(0.4, dur * 0.25)) * np.minimum(1, (t1 - t[i0:i1]) / min(0.35, dur * 0.25))
        pulse = 0.80 + 0.20 * np.sin(2 * np.pi * rate * lt)
        out[i0:i1] += (sum(np.sin(2 * np.pi * f * lt) for f in freqs) / len(freqs)) * fade * pulse * amp

    vault_t = beats_map.get("b05_vault_invite", {}).get("startSec", 11.0)
    raid_t = beats_map.get("b09_vault_raid", {}).get("startSec", 23.0)
    twist2_t = beats_map.get("b17_fake_relief", {}).get("startSec", 42.0)
    leak_t = beats_map.get("b22_vent_leak", {}).get("startSec", 56.0)
    cut_end_t = beats_map.get("b23b_cliffhanger_cut", {}).get("endSec", total_samples / SR)

    # Comedy bounce -> vault heist -> siren chase -> eerie dark thriller pulse -> hard silence on cut to black!
    chord([261.63, 311.13, 392.0], 0.0, vault_t, 0.024, 2.4)
    chord([220.0, 277.18, 329.63], vault_t, raid_t, 0.026, 2.6)
    chord([196.0, 233.08, 293.66, 369.99], raid_t, twist2_t, 0.030, 3.2)
    chord([146.83, 174.61, 220.0, 277.18], twist2_t, leak_t, 0.033, 3.8)
    # High-tension heartbeat drone right up to the cliffhanger smash-cut, then dead silence!
    chord([110.0, 164.81, 233.08], leak_t, cut_end_t, 0.036, 5.2)

    lp = butter(2, 1500 / (SR / 2), btype="low", output="sos")
    bgm = sosfilt(lp, out).astype(np.float32)
    cut_idx = min(total_samples, int(round(cut_end_t * SR)))
    bgm[cut_idx:] = 0.0
    return bgm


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
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))

    tags = {
        "softly": (0.97, 0.90),
        "quiet": (0.95, 0.88),
        "shouting": (1.03, 1.05),
    }

    voice_track = np.zeros(int(SR * 90), dtype=np.float32)
    timings, captions, sfx_events = [], [], []
    cursor = int(round(0.12 * SR))

    for beat in beats:
        sp = beat.get("speaker", "huss")
        body_role = beat.get("bodyRole", sp)
        start = cursor
        raw_txt = (beat.get("text") or "").strip()
        clean_txt = re.sub(r"\s+", " ", re.sub(r"\[[^\]]+\]", " ", raw_txt)).strip()
        parts = []
        spd, gain = 1.0, 1.0
        for tok in re.split(r"(\[[^\]]+\])", raw_txt):
            tok = tok.strip()
            if not tok:
                continue
            if tok.startswith("[") and tok.endswith("]"):
                inner = tok[1:-1].strip().lower()
                if inner.startswith("pause"):
                    p = float(inner.split(":", 1)[1]) if ":" in inner else 0.18
                    parts.append(np.zeros(int(round(SR * p)), dtype=np.float32))
                elif inner in tags:
                    spd, gain = tags[inner]
                continue
            raw, sr_out = kokoro.create(tok, voice=VOICE_NAME, speed=BASE_SPEED * spd, lang="en-us")
            assert sr_out == SR
            # Exact Adam 1.35 helium pitch & speed shift across every beat!
            seg_p = pitch_and_speed_shift(trim_silence(raw), PITCH_FACTOR)
            pk = float(np.max(np.abs(seg_p))) or 1.0
            parts.append((seg_p / pk) * (0.90 * gain))
        seg = np.concatenate(parts) if parts else np.zeros(SR // 3, dtype=np.float32)
        end = min(len(voice_track), start + len(seg))
        voice_track[start:end] += seg[: end - start]

        timings.append({
            "id": beat["id"],
            "scene": beat["scene"],
            "speaker": sp,
            "bodyRole": body_role,
            "text": clean_txt,
            "startFrame": int(round(start / SR * FPS)),
            "endFrame": int(round(end / SR * FPS)),
            "startSec": round(start / SR, 3),
            "endSec": round(end / SR, 3),
        })
        if beat.get("sfx"):
            if "sfxAtEndOffsetSec" in beat:
                sfx_pos = max(0, end + int(round(float(beat["sfxAtEndOffsetSec"]) * SR)))
            else:
                sfx_pos = max(0, start + int(round(float(beat.get("sfxDelaySec", 0)) * SR)))
            sfx_events.append((sfx_pos, beat["sfx"]))

        chunks = split_chunks(clean_txt)
        for c, (s0, s1) in zip(chunks, energy_spans(seg[: end - start], chunks)):
            cf0 = int(round((start + s0) / SR * FPS))
            cf1 = max(cf0 + 2, int(round((start + s1) / SR * FPS)))
            clean_a = re.sub(r"[^A-Za-z]", "", c)
            captions.append({
                "text": c,
                "startFrame": cf0,
                "endFrame": cf1,
                "highlight": len(clean_a) >= 3 and clean_a.isupper(),
                "speaker": sp,
            })
        cursor = end + int(round(SR * float(beat.get("gapAfterSec", 0.14))))

    # Leave 0.45s of stark pitch-black silence at the very end for the cliffhanger smash-cut impact!
    final_sec = round(timings[-1]["endSec"] + 0.45, 3)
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
        "fps": FPS,
        "sampleRate": SR,
        "durationInSeconds": round(final_sec, 3),
        "durationInFrames": total_f,
        "preset": "legacy",
        "voice": VOICE_NAME,
        "baseSpeed": BASE_SPEED,
        "pitchSpeedFactor": PITCH_FACTOR,
        "timingMode": "energy_weighted_estimated",
        "speechEnvelope": compute_env(voice_track, total_f),
        "beatTimings": timings,
        "captions": captions,
    }
    OUT_CUES_PUB.write_text(json.dumps(cues, indent=2), encoding="utf-8")
    OUT_CUES_SRC.write_text(json.dumps(cues, indent=2), encoding="utf-8")
    print(f"Generated {OUT_WAV} ({final_sec:.2f}s = {total_f} frames, voice={VOICE_NAME} pitch={PITCH_FACTOR})")
    for b in timings:
        print(f"  {b['id']:22s} [body={b['bodyRole']:11s}] {b['startSec']:5.2f}s -> {b['endSec']:5.2f}s (f{b['startFrame']}-{b['endFrame']})")


if __name__ == "__main__":
    main()
