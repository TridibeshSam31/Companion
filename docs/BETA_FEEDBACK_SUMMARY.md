# COMPANION — Phase 5 Beta Feedback System & Summary

**Status:** **No external beta tester feedback has been collected yet** (`0` external submissions in this workspace). No synthetic user feedback is included here.

---

## 1. Privacy-Conscious Feedback Process

Beta testers collect and submit feedback **manually and optionally** using [`docs/BETA_FEEDBACK_TEMPLATE.md`](file:///c:/Users/Tridibesh%20Samantroy/OneDrive/Desktop/w/docs/BETA_FEEDBACK_TEMPLATE.md):

1. **Zero Automatic Telemetry Upload:** COMPANION never transmits activity logs, app histories, websites, screenshots, or keystrokes automatically.
2. **Optional Sanitized Diagnostics:** If reporting a crash or monitoring issue, testers export a local bundle via **Settings → Updates, Onboarding & Sanitized Diagnostics → Export Diagnostics JSON**, which redacts API keys, `Bearer` tokens, `auth_token` fields, and URL query strings.
3. **Structured Qualitative Checkpoints:** Covers **Reliability**, **Accuracy**, **Cat & Onboarding Experience**, **Performance & Battery**, and **Perceived Value**.

---

## 2. Human Beta Validation Protocol (Required External Participant Runs)

Because an automated agent environment cannot replace multi-day real-world desktop habits, private beta participants are asked to validate:
1. **10-Minute Active Stopwatch Comparison (Scenario A):** Run COMPANION beside a real coding/study session for 10+ minutes and verify overview durations match actual time.
2. **Physical OS Lock & Sleep/Wake (Scenarios C & D):** Lock Windows (`Win+L`) for 5 minutes and sleep/resume the laptop overnight, verifying sleep gaps do not inflate foreground app minutes.
3. **30-Minute / 2-Hour / 8-Hour Workday Soak (`Task 2`):** Confirm laptop thermal/battery impact feels minimal and memory stays stable across normal workday usage.
4. **Live Cat Audio & Multi-Monitor Edge Dragging (`Task 4`):** Judge Kokoro voice warmth through real laptop speakers and verify speech bubble clamping across multi-DPI monitors.
5. **Real OpenAI Daily Review Evaluation (`Task 5`):** Evaluate 3–7 days of generated Daily Reviews for relevance, accuracy, and usefulness.
