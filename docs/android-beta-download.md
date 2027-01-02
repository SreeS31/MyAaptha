# Android beta distribution

Public download page: https://myaaptha.com/download

The homepage and both user/admin dashboards link to the APK and this public page. The QR code encodes the stable download page, so sharing it does not pin users to an old APK. Viewing the page and downloading the APK require no account; the installed app uses the existing MyAaptha sign-in and beta APIs.

[Android beta 10 (0.1.1+10)](https://github.com/SreeS31/MyAaptha/releases/tag/android-beta-20270102-v10) is a 130,142,424-byte Flutter profile APK signed with the existing beta debug certificate. It supports Android 7.0 and newer and uses https://myaaptha.com. Use it for testing only. Play Store production signing and iOS distribution remain separate launch gates.

Public artifact metadata is in `frontend/nextjs-app/public/mobile-app-release.json`. For a replacement APK, verify its package, minimum Android version, signature and SHA-256; publish the APK and checksum as public release assets; then update this manifest. Keep credentials and signing keys out of this file. Keep the app package/signing identity compatible for upgrades.

The QR PNG is generated locally using qrcode 8.2 and pypng 0.20220715.0, medium error correction, eight pixels per module, and a four-module quiet zone. It encodes only the public download URL. Change it only if that URL changes.

## Android acceptance on 1 January 2027

The Android 15 x86_64 emulator installed the public beta 8 package, accepted beta 9 as an in-place update, and launched it. A separate clean installation reached the sign-in screen with the authentication service ready. No credentials were entered. The 16 desktop and mobile browser cases passed. Physical device installation, browser sideload policy and production signing still require separate verification.

To repeat the package checks with Android SDK Build Tools 36, download both APKs and run the following from the repository root.

```sh
python infrastructure/verify_android_beta.py beta10.apk --previous beta9.apk --build-tools /path/to/Android/Sdk/build-tools/36.0.0
```

The verifier checks the public manifest, SHA-256, beta certificate, minimum SDK, version progression and APK alignment. Keep the production AAB verification separate. If a device says “App not installed”, record its Android version, model, source of the existing app and installer message. Avoid removing an existing installation or disabling Play Protect. Local data may be lost on removal.
