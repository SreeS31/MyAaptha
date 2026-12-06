# iPhone distribution readiness - 6 December 2026

The owner requested iOS installation from the same homepage/dashboard download card and shared URL, and confirmed Apple Developer enrollment needs setup help.

The iPhone web application is live at https://35-244-31-192.sslip.io/download#iphone and linked from the homepage/user/admin dashboards. The existing shared QR opens /download for both Android and iPhone. Safari Home Screen instructions, standalone manifest and Apple metadata use the existing application/account. Internet is required; native-only/background calling is not promised. Android APK identity and download remain unchanged.

Web source `c7a86391e169ca5f2ea07e0fcf1576ad4744a737`, tag `beta-20261206-iphone-web-r1`. CI [47656556166](https://github.com/SreeS31/MyAaptha/actions/runs/47656556166) and scanned-image validation [47656581050](https://github.com/SreeS31/MyAaptha/actions/runs/47656581050) passed. The exact frontend digest, preserved backend/schema and healthy deployment receipt are in `infrastructure/production/iphone-web-images-20261206.json`. No database migration or security-setting change was required.

Native unsigned iOS release compilation passed on macOS using Xcode 26.2, source `37f791e13ecec913bb7be0f3ac5f00bc42112fb8`, [workflow 47656961514](https://github.com/SreeS31/MyAaptha/actions/runs/47656961514). The first build failed with the default Xcode 16.4 SDK on workmanager_apple background-task types; explicit Xcode 26.2 selection fixed it. The iOS project targets 15+ and has the CocoaPods permission handlers required by existing native features. The unsigned artifact is a developer compilation check, not an installable IPA and is not publicly advertised as one.

Validation: TypeScript passed, desktop/mobile focused download checks passed, seven local iPhone WebKit checks passed, 14 hosted desktop/mobile checks and seven hosted iPhone WebKit checks passed including WCAG AA checks, manifest metadata, QR/public links and dashboard cards. Hosted private API responses were intercepted; no live synthetic accounts/data were created. Actual iPhone Home Screen/device/native acceptance remains open.

The existing iOS launch task `M16.5` is **Blocked, version 3**, with its prior snapshot/history retained and explicit enrollment/signing/TestFlight instructions. Apple membership, owner-controlled signing/provisioning, signed archive, TestFlight review, store disclosures and physical-device testing remain pending. See `docs/ios-distribution.md` for owner instructions; no Apple secrets or signed native artifact were created.
