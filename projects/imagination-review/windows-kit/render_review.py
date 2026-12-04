"""Render the private, music-only KAMI Imagination 15-second review."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile

from PIL import Image, ImageDraw

WIDTH, HEIGHT, FPS = 1080, 1920, 30
SIZE = (WIDTH, HEIGHT)
NAMES = ("lv-imagination.webp", "kami-logo.webp")


def ease(value):
    return (1 - math.cos(math.pi * min(1, max(0, value)))) / 2


def read_originals(archive, staging):
    images = []
    Image.MAX_IMAGE_PIXELS = 20_000_000
    with ZipFile(archive) as source:
        for name in NAMES:
            matches = [
                item for item in source.infolist()
                if not item.is_dir() and Path(item.filename.replace("\\", "/")).name == name
            ]
            if len(matches) != 1 or matches[0].file_size > 16 * 1024 * 1024:
                raise ValueError(f"Expected exactly one usable {name} in the ZIP")
            target = staging / name
            target.write_bytes(source.read(matches[0]))
            with Image.open(target, formats=["WEBP"]) as image:
                if image.width * image.height > Image.MAX_IMAGE_PIXELS:
                    raise ValueError(f"{name}: exceeds 20 megapixels")
                images.append(image.convert("RGB"))
    return images


def crop(image, cx, cy, fraction):
    height = min(image.height * fraction, image.width * HEIGHT / WIDTH)
    width = height * WIDTH / HEIGHT
    x = max(0, min(image.width - width, image.width * cx - width / 2))
    y = max(0, min(image.height - height, image.height * cy - height / 2))
    return image.resize(SIZE, Image.Resampling.LANCZOS, box=(x, y, x + width, y + height))


def end_card(logo):
    palette = ((0.0, (53, 11, 26)), (0.45, (31, 6, 14)), (0.68, (39, 7, 17)), (1.0, (65, 16, 31)))
    card = Image.new("RGB", SIZE)
    draw = ImageDraw.Draw(card)
    for (a, dark), (b, light) in zip(palette, palette[1:]):
        for y in range(round(a * HEIGHT), round(b * HEIGHT)):
            mix = ease((y / HEIGHT - a) / (b - a))
            color = tuple(round(left + (right - left) * mix) for left, right in zip(dark, light))
            draw.line((0, y, WIDTH, y), fill=color)
    logo_scale = 850 / max(logo.size)
    logo = logo.resize(tuple(round(size * logo_scale) for size in logo.size), Image.Resampling.LANCZOS)
    matte = Image.new("L", logo.size, 255)
    edge = min(24, logo.width // 20, logo.height // 20)
    for i in range(edge):
        ImageDraw.Draw(matte).rectangle(
            (i, i, logo.width - i - 1, logo.height - i - 1),
            outline=round(255 * ease((i + 1) / edge)),
        )
    card.paste(logo, ((WIDTH - logo.width) // 2, (HEIGHT - logo.height) // 2), matte)
    return card


def shot(product, final, scene, index):
    t = ease(index / 89)
    if scene == 0:
        return crop(product, 0.500, 0.508, 0.995 - 0.065 * t)
    if scene == 1:
        return crop(product, 0.506, 0.497 + 0.018 * t, 0.68 + 0.08 * t)
    if scene == 2:
        # Only the reflecting surface and sky in the original photograph.
        return crop(product, 0.801 + 0.032 * t, 0.800 + 0.022 * t, 0.445)
    if scene == 3:
        return crop(product, 0.502, 0.521, 0.963 - 0.103 * t)
    return final


def render(archive, music, output, ffmpeg, ffprobe):
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="kami-review-", dir=output.parent) as work:
        staging = Path(work)
        product, logo = read_originals(archive, staging)
        final = end_card(logo)
        start = Image.new("RGB", SIZE, (46, 74, 93))
        dissolves = [18, 9, 11, 11, 12]
        video = staging / "review.mp4"
        command = [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-nostdin",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1080x1920", "-r", str(FPS),
            "-i", "pipe:0", "-i", str(music), "-map", "0:v", "-map", "1:a",
            "-frames:v", "450", "-t", "15", "-c:v", "libx264", "-preset", "fast",
            "-crf", "18", "-threads", "4", "-pix_fmt", "yuv420p",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
            "-vf", "scale=out_color_matrix=bt709,format=yuv420p",
            "-c:a", "aac", "-ar", "48000", "-b:a", "192k", "-movflags", "+faststart",
            "-metadata", "title=KAMI PARFUM - Louis Vuitton Imagination - visual review",
            str(video),
        ]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            try:
                for scene in range(5):
                    previous = shot(product, final, scene - 1, 89) if scene else start
                    for index in range(90):
                        image = shot(product, final, scene, index)
                        if index < dissolves[scene]:
                            amount = ease((index + (8 if scene == 0 else 1)) / dissolves[scene])
                            image = Image.blend(previous, image, amount)
                        encoder.stdin.write(image.tobytes())
            finally:
                encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("FFmpeg render failed")
        probe = json.loads(subprocess.check_output([
            ffprobe, "-v", "error", "-count_frames", "-show_streams", "-show_format",
            "-of", "json", str(video),
        ]))
        v = next(item for item in probe["streams"] if item["codec_type"] == "video")
        a = next(item for item in probe["streams"] if item["codec_type"] == "audio")
        expected = (1080, 1920, "30/1", 450, 15.0, "h264", "aac")
        measured = (v["width"], v["height"], v["avg_frame_rate"], int(v["nb_read_frames"]),
                    float(probe["format"]["duration"]), v["codec_name"], a["codec_name"])
        if measured != expected:
            raise ValueError(f"Unexpected export format: {measured}")
        subprocess.run([ffmpeg, "-v", "error", "-xerror", "-i", str(video), "-f", "null", "-"], check=True)
        video.replace(output)
        print(f"{output} | 1080x1920 | 30 fps | 450 frames | H.264 + AAC | 15.000 s")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("music", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    args = parser.parse_args()
    render(args.archive.resolve(), args.music.resolve(), args.output, args.ffmpeg, args.ffprobe)
