"""Offline entry point for the upstream MIT v5_cis_base torch package."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import wave

parser = argparse.ArgumentParser()
parser.add_argument("model", type=Path)
parser.add_argument("sha256")
parser.add_argument("output", type=Path)
args = parser.parse_args()
with args.model.open("rb") as source:
    if hashlib.file_digest(source, "sha256").hexdigest() != args.sha256.lower():
        raise SystemExit("Silero model digest does not match the trusted local manifest")
import torch

request = json.load(sys.stdin)
model = torch.package.PackageImporter(str(args.model)).load_pickle("tts_models", "model")
model.to(torch.device("cpu"))
with torch.inference_mode():
    audio = model.apply_tts(text=request["text"], speaker=request["speaker"], sample_rate=48000)
pcm = (audio.clamp(-1, 1).mul(32767).to(torch.int16).cpu().numpy()).astype("<i2")
with wave.open(str(args.output), "wb") as output:
    output.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
    output.writeframes(pcm.tobytes())
