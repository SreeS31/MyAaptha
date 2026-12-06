# iPhone distribution setup

The owner confirmed on 6 December 2026 that Apple Developer enrollment is not set up yet and needs help. Native iOS installation remains pending, not complete. The iPhone option on the homepage/dashboard and `/download#iphone` offers the existing web application through Safari Home Screen installation meanwhile. It is labeled as a web app, requires internet, and does not claim native background calling or native-only integrations.

## Owner's first step

For testing only on the owner's own iPhone, paid enrollment is not always necessary. Use the direct-device route below when a Mac is available. Developer Program enrollment is needed for TestFlight distribution; the unsigned CI build alone cannot be installed on a physical phone.

1. Open https://developer.apple.com/programs/enroll/ and sign in with your Apple Account. Use two-factor authentication.
2. Choose Individual to use your legal name, or Organization for a registered legal entity. Organizations generally need a D-U-N-S number and legal signing authority. Apple lists Developer Program membership at USD 99/year, with local currency/pricing shown during enrollment. Only the publisher needs this membership.
3. Complete Apple's identity checks, agreement and payment yourself. Do not share account passwords or verification codes with an agent.
4. After activation, provide the public Team ID and confirm the intended legal publisher/bundle ID. The current iOS project bundle is `com.myaaptha.myaapthaMobile` and targets iOS 15+, matching the pinned Flutter SDK's minimum migration. Android uses its existing separate package/signing identity.

Apple references: [Enrollment](https://developer.apple.com/help/account/membership/program-enrollment/), [TestFlight](https://developer.apple.com/testflight/), [external tester/public-link setup](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/).

## Fastest native UI testing on the owner's iPhone

### Mac available: direct development installation

1. On the Mac, check out the repository branch `feature/launch-readiness-20261027`. Install Flutter 3.47.4, Xcode 26.2 and CocoaPods; select that Xcode installation. The existing background-task plugin requires the iOS 26 SDK even though the application's deployment target is iOS 15+.
2. In `mobile/flutter-app`, run `flutter pub get` and `flutter build ios --config-only --no-codesign --dart-define=API_BASE_URL=https://35-244-31-192.sslip.io`. Run `pod install` from `ios` if CocoaPods dependencies are not yet resolved, then open `ios/Runner.xcworkspace` in Xcode.
3. In Xcode Settings > Accounts, sign in to the owner's Apple Account. Select Runner > Signing & Capabilities, enable automatic signing and select the owner's Personal Team or paid Developer team. Use an identifier the team can provision; retain the existing bundle identifier if available. Do not commit a personal signing identity, credentials or provisioning profiles.
4. Connect and unlock the iPhone, trust the Mac and enable Developer Mode on the phone when requested. Select that phone as the Xcode run destination.
5. From `mobile/flutter-app`, use `flutter devices` to identify the connected phone, then run `flutter run -d <device-id> --dart-define=API_BASE_URL=https://35-244-31-192.sslip.io`. This installs and opens the native Flutter application for UI/UX testing. Sign in with the existing MyAaptha account.

A free Personal Team is for personal device testing, with Apple provisioning limits and short expiry; rebuild/reinstall when provisioning expires. Provider-dependent capabilities and actual device behavior still need validation. A GitHub macOS runner cannot connect to the owner's physical iPhone.

Apple's [developer account overview](https://developer.apple.com/help/account/basics/about-your-developer-account) describes Personal Team testing and its limits.

### No Mac available: signed internal TestFlight beta

An active paid Apple Developer membership and owner-controlled signing credentials are required. The existing macOS CI build can be extended to a protected signing/upload release once that setup exists. The owner can test through an internal App Store Connect tester group after Apple processes the signed build; a public external invitation link is not required for the owner's own internal testing. Public/external testing has separate TestFlight review requirements. See [internal testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers).

The current workspace is Windows, the project has no configured `DEVELOPMENT_TEAM`, and no signed iOS artifact or TestFlight invitation has been supplied. Do not label the native beta installable until signing and the selected distribution path actually succeed.

## Native build preparation

`.github/workflows/ios-build-check.yml` selects Xcode 26.2 (the existing background-task plugin requires the iOS 26 SDK) and compiles the existing Flutter application on a macOS runner with no signing keys. The CocoaPods project enables only the contacts, camera, microphone, photo and notification handlers already used by the application and described in Info.plist. Build receipts identify the source, bundle and minimum iOS version.

The unsigned `.app` artifact is a compilation check for developers. It is **not an installable iPhone app**, is not linked from the public download page, and does not prove physical-device or TestFlight acceptance. No Apple account, certificates, profiles or provider credentials are created or used by this workflow.

After enrollment: register the App ID, create the App Store Connect app, configure owner-controlled distribution signing/provisioning in a protected release environment, create and verify a signed archive, upload it, and complete Apple's TestFlight external-testing review. An APNs push key is different from the distribution certificate/profile and App Store Connect credentials. Handle secrets through protected environment secrets or Secret Manager references, never chat, Git or public download metadata.

When Apple supplies an approved public TestFlight link, verify it and update `frontend/nextjs-app/public/ios-app-release.json`. `iphoneInstallLink` accepts official TestFlight/App Store links only. The same component then exposes the native installation link on the homepage, user/admin dashboards and download page without presenting unsigned files as installable apps.

## iPhone web application

The web manifest starts `/dashboard` in standalone mode; Apple web-app metadata uses the existing MyAaptha icon. There is no service worker or offline cache for private messages, financial data or relationship records. Users open Safari, choose Share > Add to Home Screen, enable Open as Web App if offered, then sign in with their normal MyAaptha account. [Apple's instructions](https://support.apple.com/guide/iphone/iphea86e5236/ios).

Current iOS store/device/signing launch gates remain open until their actual acceptance evidence exists. Saving project setup inputs or publishing web instructions does not complete them.

Unsigned native compilation passed on macOS with source `37f791e13ecec913bb7be0f3ac5f00bc42112fb8`: [build check](https://github.com/SreeS31/MyAaptha/actions/runs/47656961514). The first attempt used the runner default Xcode 16.4 and failed on the background-task plugin; selecting Xcode 26.2 resolved the SDK error. This build remains unsigned and cannot be installed on an iPhone.
