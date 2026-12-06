# iPhone distribution setup

The owner confirmed on 6 December 2026 that Apple Developer enrollment is not set up yet and needs help. Native iOS installation remains pending, not complete. The iPhone option on the homepage/dashboard and `/download#iphone` offers the existing web application through Safari Home Screen installation meanwhile. It is labeled as a web app, requires internet, and does not claim native background calling or native-only integrations.

## Owner's first step

1. Open https://developer.apple.com/programs/enroll/ and sign in with your Apple Account. Use two-factor authentication.
2. Choose Individual to use your legal name, or Organization for a registered legal entity. Organizations generally need a D-U-N-S number and legal signing authority. Apple lists Developer Program membership at USD 99/year, with local currency/pricing shown during enrollment. Only the publisher needs this membership.
3. Complete Apple's identity checks, agreement and payment yourself. Do not share account passwords or verification codes with an agent.
4. After activation, provide the public Team ID and confirm the intended legal publisher/bundle ID. The current iOS project bundle is `com.myaaptha.myaapthaMobile` and targets iOS 15+, matching the pinned Flutter SDK's minimum migration. Android uses its existing separate package/signing identity.

Apple references: [Enrollment](https://developer.apple.com/help/account/membership/program-enrollment/), [TestFlight](https://developer.apple.com/testflight/), [external tester/public-link setup](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/).

## Native build preparation

`.github/workflows/ios-build-check.yml` selects Xcode 26.2 (the existing background-task plugin requires the iOS 26 SDK) and compiles the existing Flutter application on a macOS runner with no signing keys. The CocoaPods project enables only the contacts, camera, microphone, photo and notification handlers already used by the application and described in Info.plist. Build receipts identify the source, bundle and minimum iOS version.

The unsigned `.app` artifact is a compilation check for developers. It is **not an installable iPhone app**, is not linked from the public download page, and does not prove physical-device or TestFlight acceptance. No Apple account, certificates, profiles or provider credentials are created or used by this workflow.

After enrollment: register the App ID, create the App Store Connect app, configure owner-controlled distribution signing/provisioning in a protected release environment, create and verify a signed archive, upload it, and complete Apple's TestFlight external-testing review. An APNs push key is different from the distribution certificate/profile and App Store Connect credentials. Handle secrets through protected environment secrets or Secret Manager references, never chat, Git or public download metadata.

When Apple supplies an approved public TestFlight link, verify it and update `frontend/nextjs-app/public/ios-app-release.json`. `iphoneInstallLink` accepts official TestFlight/App Store links only. The same component then exposes the native installation link on the homepage, user/admin dashboards and download page without presenting unsigned files as installable apps.

## iPhone web application

The web manifest starts `/dashboard` in standalone mode; Apple web-app metadata uses the existing MyAaptha icon. There is no service worker or offline cache for private messages, financial data or relationship records. Users open Safari, choose Share > Add to Home Screen, enable Open as Web App if offered, then sign in with their normal MyAaptha account. [Apple's instructions](https://support.apple.com/guide/iphone/iphea86e5236/ios).

Current iOS store/device/signing launch gates remain open until their actual acceptance evidence exists. Saving project setup inputs or publishing web instructions does not complete them.

Unsigned native compilation passed on macOS with source `37f791e13ecec913bb7be0f3ac5f00bc42112fb8`: [build check](https://github.com/SreeS31/MyAaptha/actions/runs/47656961514). The first attempt used the runner default Xcode 16.4 and failed on the background-task plugin; selecting Xcode 26.2 resolved the SDK error. This build remains unsigned and cannot be installed on an iPhone.
