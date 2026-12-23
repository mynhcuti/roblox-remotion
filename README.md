## Góp ý về chuyển động nhân vật

Dự án dựng video dọc bằng Remotion và Three.js ở 30 hình/giây. Mình muốn cải thiện đoạn nhân vật đang bước thì dừng lại, quay đầu và phản ứng với lời thoại. Làm sao giữ chân trụ đúng chỗ mà vai và đầu vẫn chuyển động tự nhiên?

- [poses.ts](src/animation/poses.ts) tính tư thế theo từng khung hình. Xem `evaluatePoseWithMotion` và phần bù độ cao `computeAutoGroundDeltaY`.
- [keyframeClips.ts](src/animation/keyframeClips.ts) lấy mẫu chuyển động giữa các mốc bằng `sampleKeyframeClip`.
- [acting.ts](src/animation/acting.ts) và [CastCharacter.tsx](src/components/CastCharacter.tsx) là nơi xem cách gắn hành động và biểu cảm vào nhân vật.

Bạn có thể góp ý trong Issues bằng một ví dụ về thời điểm đặt chân, cách chuyển giữa hai tư thế hoặc cách kiểm tra độ trượt chân theo từng frame.

Bản công khai gồm mã nguồn, kịch bản và dữ liệu thời gian. Để kiểm tra kiểu dữ liệu, chạy `npm ci` rồi `npm run typecheck`. Để chạy kiểm thử diễn xuất, cài thêm gói bằng `npm --prefix admin ci` rồi chạy `node admin/node_modules/tsx/dist/cli.mjs --test admin/tests/acting.test.ts`.

Hiện tại, 3/6 kiểm thử diễn xuất chưa đạt. Trong [acting.test.ts](admin/tests/acting.test.ts#L66-L77), nhân vật chuyển từ nói chuyện sang ngạc nhiên ở frame 22. Giá trị biểu cảm mắt ở các frame 22, 24 và 26 chưa tăng dần như kiểm thử mong đợi. Typecheck cũng cần tệp src/data/huss-power-zero-cues.json do [script âm thanh](scripts/build-huss-power-zero-audio.py) tạo ra.

Để render đầy đủ, bạn cần tự cung cấp avatar, bản đồ, texture, skybox, âm thanh và mô hình Kokoro phù hợp. Dữ liệu quản trị riêng và bộ công cụ explainer-video độc lập không đi kèm.

# Roblox Remotion — Конвейер 3D Roblox Shorts (`9:16`)

Готовый конструктор для сборки и рендера вертикальных **3D Roblox Shorts (`1080×1920`, `30 fps`, `45–60 сек`)** в **Remotion + Three.js** с озвучкой **Kokoro TTS (`am_adam` — гелиевый ускоренный голос)**, панорамными облачными скайбоксами (день / ночь / закат) и шумовыми PBR-материалами.

---

## Быстрый старт (как собрать новый ролик из промпта)

В проекте записан локальный скилл [`.agents/skills/roblox-short-factory/SKILL.md`](.agents/skills/roblox-short-factory/SKILL.md) и правила [`AGENTS.md`](AGENTS.md). Просто напиши идею/закон для нового ролика, например:
> *"Сделай Short: In this town, каждому при рождении выдают 100 шагов в день — если шаги кончатся, ты замерзаешь до рассвета. Добавь локацию ночной спальни и школьного коридора."*

Агент сам:
1. Напишет сценарий в `stories/<slug>.json` (16–20 фраз, 45–60 сек).
2. Озвучит его голосом **`am_adam` (гелиевый + ускоренный)** через `scripts/generate-kokoro-tts.py` → `public/soundtrack.wav` + `public/kokoro-cues.json`.
3. Назначит персонажей через `<CastCharacter />` (встроенный **Huss** или импортированные Roblox-аватары из **Model Factory**).
4. Использует `RobloxTown` или создаст новую 3D-локацию в `src/locations/` с `<RobloxSkybox />` и `<NoiseMaterial />`.
5. Проверит ключевые кадры (`remotion still`) и отрендерит финальный `.mp4`.

---

## Команды

```powershell
# 1. Сгенерировать озвучку (am_adam, гелиевый pitch_factor=1.35, base_speed=1.02) + SFX + субтитры
python scripts/generate-kokoro-tts.py --script stories/smile-law.json

# 2. Открыть интерактивное превью в Remotion Studio
npm.cmd run dev

# 3. Проверить TypeScript
npm.cmd run typecheck

# 4. Отрендерить контрольный кадр PNG
npx.cmd remotion still src/index.ts SmileLawShort out/preview.png --frame=90 --gl=angle

# 5. Отрендерить финальное видео 9:16 @ 30fps
npx.cmd remotion render src/index.ts SmileLawShort out/in-this-town-smile-law.mp4 --gl=angle --concurrency=4
```

---

## Озвучка (Kokoro TTS — `am_adam` Helium)

| Параметр | Значение по умолчанию | Описание |
| :--- | :--- | :--- |
| `voice` | `am_adam` | Локальная модель `models/kokoro-v1.0.onnx` |
| `--base-speed` | `1.02` | Базовая скорость речи до ресемплинга |
| `--pitch-factor` | `1.35` | Подъём тона (`+5.2` полутона, гелиевый «бурундук» без потери чёткости) + ускорение |

Подстроить высоту/скорость можно флагами:
```powershell
python scripts/generate-kokoro-tts.py --script stories/smile-law.json --pitch-factor 1.38 --base-speed 1.04
```

---

## Структура проекта

```text
roblox-remotion/
├── .agents/skills/roblox-short-factory/SKILL.md   # Локальный скилл-конвейер проекта
├── AGENTS.md                                      # Инструкция для ИИ-агентов в корне проекта
├── scripts/generate-kokoro-tts.py                 # Генератор озвучки (am_adam helium), BGM, SFX и таймингов
├── stories/
│   └── smile-law.json                             # Пример сценария-чертежа для конструктора
├── public/
│   ├── soundtrack.wav / kokoro-cues.json          # Сгенерированная дорожка и пословные субтитры
│   └── assets/
│       ├── catalog-index.json                     # Индекс ресурсов (Huss, imported-avatars, skyboxes)
│       ├── imported-avatars/                      # Аватары пользователей Roblox, импортированные через Model Factory
│       └── skyboxes/                              # 360° облачные скайбоксы: day / night / sunset
└── src/
    ├── assets/catalog.ts                          # Типизированный TS-каталог (Huss + ImportedAvatarCastRef + skyboxes)
    ├── animation/poses.ts                         # Процедурные позы (idle, walk, run, talk, wave, shocked, point, sit, count_up, hesitate, glance_turn)
    ├── materials/robloxMaterials.tsx              # Процедурные шумовые PBR-текстуры + bump (NoiseMaterial)
    ├── components/
    │   ├── HussCharacter.tsx                      # Единственный встроенный 3D-персонаж Huss (R6)
    │   ├── CastCharacter.tsx                      # Единый рендерер Huss и аватаров Model Factory с проверкой ролей
    │   ├── RobloxSkybox.tsx                       # 360° скайбокс с облаками + освещение (day/night/sunset/alert)
    │   ├── RuleProps.tsx                          # 3D-пропы и сюжетные объекты
    │   └── ShortsHUD.tsx                          # Чистые 9:16 субтитры
    ├── scene/RobloxTown.tsx                       # 3D-город (Мэрия, Больница, Полиция, Школа, дома, деревья, фонари)
    ├── locations/                                 # Папка для новых кастомных 3D-локаций под сценарии
    └── scenes/
        ├── UniversalShort.tsx                     # Универсальная сцена для новых историй из Admin Panel
        └── ExtraWindowShort.tsx                   # Эпизод "The Extra Window" (роли назначаются через castMap)
```
