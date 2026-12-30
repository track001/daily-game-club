# Daily Game Club Score Capture beta (0.1.0)

This is a WebExtension, not an iOS app yet. When enabled on supported LinkedIn game pages, it observes the visible game result, extracts the puzzle number and only explicit score fields, and queues a draft in extension-local storage. A small dock appears when a score is detected. The dock also appears when you return to the Game Club website. The extension popup can reopen reviewed scores until they expire. A score must be reviewed and saved by the player; the extension cannot authenticate a player's score.

## Desktop beta
Unzip the distribution archive or use this directory. In Chrome/Chromium open `chrome://extensions`, enable Developer mode, choose Load unpacked, and select this folder. On current macOS Safari, use Settings > Developer > Add Temporary Extension if available; enable the extension and allow it only on its listed sites. Official Apple instructions: https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension

## iPhone beta
Use Apple's [Safari Web Extension Packager](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect) in App Store Connect (enrolled Apple Developer account required). Upload a ZIP of the extension contents, package the iOS app, and distribute via TestFlight to invited testers. Alternatively, convert with Xcode and run a signed development build on a device. After installing, enable the extension via Safari's Extensions controls and grant website access to the listed domains. The Home Screen web app itself cannot access another app or website's result. The game must be played in Safari.

## Beta acceptance checklist (real devices)
1. Visit today's Queens in Safari (not the LinkedIn native app). Start a puzzle and wait several seconds; no score should appear.
2. Finish the puzzle; the toast should show the captured time. Check mistakes/hints match only the badges actually shown.
3. Close the game without reviewing. Open Game Club in Safari; the capture dock should appear. Review the result (correct date, number, and time); leave it unsaved during testing.
4. Repeat with Zip, check backtracks. Repeat with Pinpoint (including a final failed result). Test Tango and Crossclimb as available.
5. Close and reopen Safari; verify the queue survives. Review then dismiss. Return to the publisher; dismissed results should not reappear.
6. Try a different-day or practice puzzle; it must not create today's draft. Check the site's regular paste/screenshot input works when the extension is disabled.
7. Report device/iOS version, game, what the completion panel actually showed, and what was captured. Do not share a password, account data, or puzzle answer.

## Privacy and permissions
Only LinkedIn game URL paths and the Game Club URL are matched; exact paths checked before extraction. Storage is local to the extension, not synchronized; drafts older than seven days are excluded and purged on the next new capture. Dismiss immediately drops the score fields but keeps a short-lived tombstone to prevent recapture. No background worker, cookies, cross-site requests, private publisher APIs, external analytics or automatic account writes. Draft review uses a URL fragment and the site checks the score format and numbered calendar; URL fragments can be fabricated. Missing badges stay unknown. Supported publisher interfaces can change. The beta does not currently capture NYT or independent games, games opened in native apps, or result screens whose visible text lacks a recognized final format.
