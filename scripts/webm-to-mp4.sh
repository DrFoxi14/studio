#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "Usage: $0 input.webm [output.mp4]" >&2
  exit 2
fi

INPUT="$1"
OUTPUT="${2:-${INPUT%.*}.mp4}"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "FFmpeg was not found. Install it first (macOS: brew install ffmpeg)." >&2
  exit 1
fi

if [ ! -f "$INPUT" ]; then
  echo "Input file does not exist: $INPUT" >&2
  exit 1
fi

ffmpeg -hide_banner -y -i "$INPUT" \
  -map 0:v:0 -map '0:a?' \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -movflags +faststart \
  "$OUTPUT"

echo "Created: $OUTPUT"
