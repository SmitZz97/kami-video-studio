"""Create unaccelerated Silero voice auditions and timed editing assets."""
import argparse
from array import array
from html import escape
import json
from pathlib import Path
import shutil
import sys
import wave

RATE = 48000
VOICES = {"ru_larisa": "Лариса", "ru_zhadyra": "Жадыра", "ru_zara": "Зара"}
LEAD = 0.16
TAIL = 0.08


def save_wav(path, pcm):
    with wave.open(str(path), "wb") as stream:
        stream.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        stream.writeframes(pcm)


def timestamp(sample):
    ms = round(sample * 1000 / RATE)
    sec, ms = divmod(ms, 1000)
    minute, sec = divmod(sec, 60)
    return f"00:{minute:02}:{sec:02},{ms:03}"


def audition_assets(out, samples, lines):
    report = []
    for speaker, takes in samples.items():
        folder = out / speaker
        folder.mkdir(exist_ok=True)
        audition = bytearray()
        aligned = bytearray(15 * RATE * 2)
        fitted = True
        subtitles = []
        results = []
        for index, (pcm, line) in enumerate(zip(takes, lines, strict=True), 1):
            save_wav(folder / f"line-{index:02}.wav", pcm)
            length = len(pcm) // 2
            audition += pcm + bytes(round(RATE * 0.33) * 2)
            start = round((line["from"] + LEAD) * RATE)
            end = start + length
            fits = end <= round((line["to"] - TAIL) * RATE)
            fitted &= fits
            results.append({
                "line": index, "text": line["caption"], "seconds": round(length / RATE, 3),
                "fits": fits, "slot": [line["from"], line["to"]],
            })
            if fits:
                aligned[start * 2:end * 2] = pcm
                subtitles.append(f'{index}\n{timestamp(start)} --> {timestamp(end)}\n{line["caption"]}\n')
        save_wav(folder / "audition.wav", audition)
        if fitted:
            save_wav(folder / "voice-15s.wav", aligned)
            (folder / "subtitles.srt").write_text("\n".join(subtitles), encoding="utf-8")
        else:
            for filename in ("voice-15s.wav", "subtitles.srt"):
                (folder / filename).unlink(missing_ok=True)
        report.append({"speaker": speaker, "fits_all": fitted, "lines": results, "tempo": 1})
    (out / "voice-timing.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    render_index(out, report)


def render_index(out, report):
    sections = []
    for entry in report:
        speaker = entry["speaker"]
        timings = "".join(
            f'<li>{escape(line["text"])} — {line["seconds"]:.2f} с'
            + ("" if line["fits"] else " · не помещается в сцену") + "</li>"
            for line in entry["lines"]
        )
        sections.append(f'<section><h2>{VOICES[speaker]} <small>{speaker}</small></h2>'
                        f'<audio controls preload="metadata" src="{speaker}/audition.wav"></audio>'
                        f'<ol>{timings}</ol></section>')
    (out / "Listen.html").write_text(
        '<!doctype html><html lang="ru"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        '<title>Silero · Imagination</title>'
        '<style>body{background:#151820;color:#eef3fc;font:16px system-ui;max-width:760px;'
        'padding:24px;margin:auto}section{border-top:1px solid #48515f;margin-top:24px}'
        'audio{width:min(100%,520px)}small{color:#bec9d9;font-size:.65em}</style>'
        '<h1>Три пробы для Imagination</h1>'
        '<p>Темп 1×. Прослушайте интонацию, Louis Vuitton Imagination и KAMI PARFUM. '
        'Для выбора введите ID выбранного голоса в открытом PowerShell.</p>'
        + "".join(sections) + "</html>", encoding="utf-8",
    )


def synthesize(model_path, scenario, output):
    import torch

    torch.set_num_threads(min(4, torch.get_num_threads()))
    model = torch.package.PackageImporter(str(model_path)).load_pickle("tts_models", "model")
    model.to(torch.device("cpu"))
    asset = json.loads(scenario.read_text(encoding="utf-8"))
    if set(asset["speakers"]) != set(VOICES) or asset["tempo"] != 1:
        raise ValueError("The audition expects the three CIS women at natural tempo")
    output.mkdir(parents=True, exist_ok=True)
    takes = {}
    with torch.inference_mode():
        for speaker in asset["speakers"]:
            takes[speaker] = []
            for line in asset["lines"]:
                wave_tensor = model.apply_tts(
                    text=line["tts"], speaker=speaker, sample_rate=RATE
                ).detach().reshape(-1).cpu()
                if not wave_tensor.numel() or not torch.isfinite(wave_tensor).all():
                    raise ValueError(f"Invalid waveform from {speaker}")
                peak = float(wave_tensor.abs().max())
                if peak < 0.004:
                    raise ValueError(f"Silence from {speaker}")
                active = (wave_tensor.abs() > max(0.002, peak * 0.009)).nonzero().reshape(-1)
                waveform = wave_tensor[
                    max(0, int(active[0]) - int(0.045 * RATE)):
                    min(wave_tensor.numel(), int(active[-1]) + int(0.065 * RATE))
                ].clone()
                fade = min(240, waveform.numel() // 2)
                if fade:
                    ramp = torch.linspace(0, 1, fade)
                    waveform[:fade] *= ramp
                    waveform[-fade:] *= ramp.flip(0)
                pcm = array("h", (waveform * (0.72 / peak) * 32767).to(torch.int16).tolist())
                if sys.byteorder != "little":
                    pcm.byteswap()
                takes[speaker].append(pcm.tobytes())
            print(f"{speaker}: five takes", flush=True)
    audition_assets(output, takes, asset["lines"])


def select_voice(out, voice):
    folder = out / voice
    audition = folder / "audition.wav"
    if not audition.exists():
        raise FileNotFoundError(f"Run the voice auditions before selecting {voice}")
    selected = out / "selected"
    selected.mkdir(exist_ok=True)
    for filename in ("voice-15s.wav", "subtitles.srt"):
        (selected / filename).unlink(missing_ok=True)
    shutil.copy2(audition, selected / "audition.wav")
    for line in folder.glob("line-*.wav"):
        shutil.copy2(line, selected / line.name)
    fits = (folder / "voice-15s.wav").exists()
    if fits:
        for filename in ("voice-15s.wav", "subtitles.srt"):
            shutil.copy2(folder / filename, selected / filename)
    (selected / "choice.json").write_text(json.dumps({
        "speaker": voice, "fits_all": fits, "approval": "audition selection only"
    }, indent=2), encoding="utf-8")
    print(f"Selected {voice}. " + ("Timed WAV and SRT are ready." if fits
          else "At least one line needs a different take or timing; individual WAV files are ready."))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--scenario", type=Path)
    parser.add_argument("--select", choices=VOICES)
    args = parser.parse_args()
    if args.select:
        select_voice(args.out, args.select)
    else:
        if not args.model or not args.scenario:
            parser.error("--model and --scenario are required for synthesis")
        synthesize(args.model, args.scenario, args.out)
