#!/usr/bin/env python3
"""
High-precision HSV Chroma-Key + Despill utility using ImageMagick or pure Python PNG/PPM handling.
Removes pure green (#00FF00) background cleanly including anti-aliased edge pixels (green spill suppression)
so layered game sprites (chairs, props, heroine poses, emotes) composite without green halos.
"""
import subprocess
import sys
from pathlib import Path

def key_out_green(src: Path, dst: Path, resize: str | None = None):
    # ImageMagick pipeline:
    # 1. Convert to RGBA
    # 2. Compute green-excess alpha mask & despill green channel on semi-transparent edges
    cmd = [
        "convert",
        str(src),
        "-alpha", "set",
        # Fuzz-key bright green background
        "-fuzz", "24%",
        "-transparent", "#00ff00",
        "-fuzz", "18%",
        "-transparent", "#00e600",
        "-fuzz", "15%",
        "-transparent", "#1aff1a",
        # Despill remaining edge pixels where G > max(R, B)
        "-channel", "G",
        "-fx", "g > max(r,b)*1.08 ? (r+b)/2 : g",
        "+channel",
    ]
    if resize:
        cmd.extend(["-resize", resize])
    cmd.append(str(dst))
    subprocess.run(cmd, check=True)

if __name__ == "__main__":
    for p in sys.argv[1:]:
        path = Path(p)
        out = path.with_suffix(".webp")
        key_out_green(path, out, "960x960>")
        print(f"Keyed: {path} -> {out}")
