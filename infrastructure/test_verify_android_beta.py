import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import verify_android_beta as beta


class AndroidBetaTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name)
        self.apk = root / "test.apk"
        self.apk.write_bytes(b"fixture")
        metadata = root / "release.json"
        metadata.write_text(json.dumps(dict(
            bytes=7, sha256=hashlib.sha256(b"fixture").hexdigest(),
            package="test.app", versionCode=9, version="1", minimumAndroid="7.0",
        )), encoding="utf-8")
        patcher = patch.object(beta, "MANIFEST", metadata)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_incomplete_and_modified_downloads(self):
        for content in (b"short", b"altered"):
            self.apk.write_bytes(content)
            with self.assertRaisesRegex(ValueError, "size|checksum"):
                beta.verify(self.apk, Path("."))

    def test_reject_unexpected_certificate(self):
        with patch.object(beta.subprocess, "check_output", return_value="Signer #1 certificate SHA-256 digest: abcd"):
            with self.assertRaisesRegex(ValueError, "certificate"):
                beta.verify(self.apk, Path("."))

    def test_reject_downgrade_identity_change_or_higher_minimum(self):
        current = ("test.app", 9, "1", 24)
        for previous in (("test.app", 10, "1", 24), ("other", 8, "1", 24), ("test.app", 8, "1", 23)):
            with patch.object(beta, "inspect", side_effect=[current, previous]):
                with self.assertRaisesRegex(ValueError, "upgraded"):
                    beta.verify(self.apk, Path("."), Path("previous.apk"))
