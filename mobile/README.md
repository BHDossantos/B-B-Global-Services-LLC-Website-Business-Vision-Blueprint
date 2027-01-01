# B&B Global native QA companion

The native iOS and Android previews offer an offline release-recovery checklist and links to the existing public B&B assessment and contact pages. Checklist selections remain on-screen only; no account, analytics, application permissions, forms, payments, or production API calls are added. The app does not book an appointment.

GitHub Actions runs for changes under `mobile/` and can be dispatched manually. It publishes an Android debug APK and iOS simulator app archive as QA artifacts. Neither is an App Store or Google Play release. The Android debug signer is runner-local; iOS uses an ad-hoc simulator signature, not a distribution identity.

For a real release, verify bundle identifiers, formal signing ownership, app icons and store assets, review guidance, accessibility on devices, privacy disclosures, and store target-API requirements. The iOS simulator build is not an iPhone archive or TestFlight build. No store credentials belong in this repository.
