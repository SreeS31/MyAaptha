"""Verify the downloaded Android beta and its upgrade path using local SDK tools."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess


MANIFEST = Path(__file__).resolve().parents[1] / "frontend/nextjs-app/public/mobile-app-release.json"
BETA_SIGNER = "21c525470dca70795b236fd2a21921048c0bc04a37a068e16d29ccd5dfae3a5a"


def check(condition, message):
    if not condition:
        raise ValueError(message)


def inspect(apk, tools):
    def run(tool, *args):
        suffix = (".bat" if tool == "apksigner" else ".exe") if os.name == "nt" else ""
        return subprocess.check_output(
            [str(tools / (tool + suffix)), *args, str(apk.resolve())],
            text=True, encoding="utf-8", errors="replace",
        )

    certs = run("apksigner", "verify", "--print-certs")
    signers = re.findall(r"Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]+)", certs)
    check([s.lower() for s in signers] == [BETA_SIGNER], "Unexpected beta signing certificate")
    badging = run("aapt", "dump", "badging")
    package = re.search(r"package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", badging)
    minimum = re.search(r"sdkVersion:'(\d+)'", badging)
    check(package and minimum, "Missing package or minimum Android version")
    return package[1], int(package[2]), package[3], int(minimum[1])


def verify(apk, tools, previous=None):
    release = json.loads(MANIFEST.read_text(encoding="utf-8"))
    check(apk.stat().st_size == release["bytes"], "Incomplete or unexpected APK size")
    digest = hashlib.sha256()
    with apk.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    check(digest.hexdigest() == release["sha256"], "APK checksum mismatch")
    name, code, version, minimum = inspect(apk, tools)
    check((name, code, version) == (release["package"], release["versionCode"], release["version"]),
          "APK package or version does not match public metadata")
    check(minimum == 24 and release["minimumAndroid"] == "7.0", "Review minimum Android compatibility")
    if previous:
        old_name, old_code, _, old_min = inspect(previous, tools)
        check(old_name == name and old_code < code and old_min >= minimum,
              "Previous package cannot be upgraded on all previously supported Android versions")
    align = tools / ("zipalign.exe" if os.name == "nt" else "zipalign")
    subprocess.run([str(align), "-c", "-P", "16", "4", str(apk.resolve())], check=True)
    print(f"Verified {name} beta {code}, minimum SDK {minimum}, SHA-256 {digest.hexdigest()}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("--build-tools", type=Path, required=True)
    parser.add_argument("--previous", type=Path)
    args = parser.parse_args()
    verify(args.apk, args.build_tools, args.previous)
