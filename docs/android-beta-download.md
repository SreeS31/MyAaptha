# Android beta distribution

Public download page: https://35-244-31-192.sslip.io/download

The homepage and both user/admin dashboards link to the APK and this public page. The QR code encodes the stable download page, so sharing it does not pin users to an old APK. Viewing the page and downloading the APK require no account; the installed app uses the existing MyAaptha sign-in and beta APIs.

The current Android 7.0+ APK is version 0.1.0, a debug-signed testing build, not a Play Store production release. The file is distributed through the public GitHub release `android-beta-20261206-calendar`; the 224,544,585-byte APK is not stored in Git. iOS distribution and production signing remain separate release work.

Public artifact metadata is in `frontend/nextjs-app/public/mobile-app-release.json`. For a replacement APK, verify its package, minimum Android version, signature and SHA-256; publish the APK and checksum as public release assets; then update this manifest. Keep credentials and signing keys out of this file. Keep the app package/signing identity compatible for upgrades.

The QR PNG is generated locally using qrcode 8.2 and pypng 0.20220715.0, medium error correction, eight pixels per module, and a four-module quiet zone. It encodes only the public download URL. Change it only if that URL changes.

Validation: eight desktop/mobile browser cases cover anonymous access, homepage navigation, both dashboard roles, QR loading, copy-link behavior, narrow-screen layout and WCAG AA checks. APK signature verification and an anonymous public binary download probe were performed separately. Hosted checks supplement the build/security workflows and immutable frontend image verification; they do not certify every device or all mobile features.

The 6 December beta adds the personal calendar, reviewed greetings and meeting invitations. Its signing certificate matches the preceding beta for Android upgrades. Native source: `2011dbb1c217125c07701295689ffbffff9b67ec`.
