# Imagination · Windows kit

Этот автономный набор создаёт визуальную пробу KAMI PARFUM из предоставленных WebP и три женские пробы Silero. Исходные изображения в набор не входят. Монтаж и синтез выполняются на вашем компьютере. Набор пользуется интернетом для загрузки бесплатных зависимостей и официальных весов.

## Запуск на Windows 10/11

1. Распакуйте `KAMI_Imagination_Windows_Kit.zip` в отдельную папку. Положите рядом свой исходный `KAMI_Imagination_assets.zip`. В нём должны быть `kami-logo.webp` и `lv-imagination.webp`.
2. Откройте PowerShell в этой папке и запустите:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Prepare-KamiReview.ps1 -AssetZip .\KAMI_Imagination_assets.zip
```

Параметр ExecutionPolicy действует только на дочерний процесс. Скрипт использует Winget для установки отсутствующих Python 3.11 и FFmpeg. Pillow и CPU-версия PyTorch устанавливаются в отдельное окружение `.venv`. Для синтеза не требуются CUDA, подписка или API-ключ. RTX 3070 не нужна для запуска этого набора. Если Winget отсутствует, установите [Python 3.11](https://www.python.org/downloads/) и [FFmpeg/FFprobe](https://ffmpeg.org/download.html#build-windows) вручную, затем откройте новое окно PowerShell.

Визуальный MP4 создаётся первым. Если загрузка модели не удастся, готовая визуальная проба останется в `KAMI-review-output`. Для опционального ручного импорта используйте `-ModelPath C:\Models\v5_cis_base.pt`. Указывайте только проверенный официальный файл. Он содержит пакет PyTorch, который может исполнять код при загрузке. SHA-256 используемого файла записывается рядом с результатами.

### Только визуальный MP4

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Prepare-KamiReview.ps1 -AssetZip .\KAMI_Imagination_assets.zip -SkipVoice
```

Выход — `KAMI-review-output\LV_Imagination_KAMI_Visual_Review.mp4`. В черновике 15 секунд, 1080 × 1920, 30 FPS, H.264 и AAC. В звуке только инструментальная фонограмма. Крупные планы и отражение получаются кадрированием оригинального фото. В финале логотип показывается целиком на бордовом фоне.

### Только озвучка и выбор голоса

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Prepare-KamiReview.ps1 -SkipVideo
```

Скрипт загрузит официальный Silero `v5_cis_base.pt`, синтезирует Ларису, Жадыру и Зару, затем откроет `KAMI-review-output\voices\Listen.html`. На странице можно отдельно прослушать голоса и увидеть измеренную длительность каждой реплики. Темп каждой пробы — исходный, 1×. Проверяйте особенно «Louis Vuitton Imagination» и «KAMI PARFUM». Введите выбранный ID голоса в PowerShell или выберите позже:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Prepare-KamiReview.ps1 -SelectVoice ru_larisa
```

- `voices\<ID>\audition.wav` — проба со всеми репликами подряд. Отдельные дубли лежат рядом в `line-01.wav` … `line-05.wav`.
- `voices\voice-timing.json` — длительности, границы слотов и список реплик, которые в них не поместились.
- `voices\selected` — файлы выбранного голоса для монтажёра. Если все реплики помещаются, будут также `voice-15s.wav` и `subtitles.srt`. Длинные реплики сохраняются в отдельных WAV без обрезки или ускорения. Тогда для точной сборки нужен другой дубль или ручное согласование тайминга.
- `-NoPrompt` создаёт пробы без открытия браузера и ожидания выбора. Если меняли расположение результатов через `-OutputDirectory`, укажите тот же путь при выборе.

## Источники и статус

В набор входит оригинальная музыка из предыдущей пробы с лицензией [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). У выбранной модели [Silero v5_cis_base лицензия MIT](https://github.com/snakers4/silero-models/blob/master/LICENSE_CIS). [Официальные сведения о голосах и ударениях](https://github.com/snakers4/silero-models#tts-models-for-cis-languages)

Визуальный ролик предназначен для художественного просмотра. Выбор голоса в скрипте фиксирует материал для монтажа. Публикация требует отдельного утверждения ролика и подтверждения прав на исходные изображения.
