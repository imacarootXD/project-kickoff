# Roadmap — Phase 1 (see docs/BRIEF.md)

- [x] Enable Lovable Cloud; data model (profiles, sessions, messages, reports, concepts, beliefs, concept links, persona) with per-user access rules
- [x] Sign-in: email and password plus Google; display name stored on profile
- [x] AI student (streaming, JSON validated with zod) and evaluator, separate prompt files
- [x] Home, teaching screen with coach panel, report, reports list, delete session
- [x] Turn limit, older-turn summarising, token usage developer panel
- [x] Accessibility pass; "what is stored" note
- [x] Tests: AI response parsing, session save/restore, report generation (AI mocked), delete
- [x] README with beginner setup steps and noted defaults
- [x] Check teaching, refresh/restore, finish, reports list, delete, sign-out, forms and 200% zoom in the running app as a temporary test user
- [ ] Owner to try Google sign-in and confirm an email account; these need a real account and inbox


# Phase 2 (approved)

- [x] Personalities and prior-knowledge choices, saved per session and used by the student
- [x] Browser speech input with editable text, privacy note and typing fallback
- [x] Whiteboard with explicit sharing, zoom/pan and persistent per-session allowance
- [x] PDF, DOCX and TXT notes used by the evaluator; exact source quotes validated
- [x] Separate live misconception checker; verified quotes, confidence and token accounting
- [x] Teaching-style report and confusion trend; old reports still readable
- [x] AI exam with separate setter/student/marker and saved score
- [x] Topic progress from saved reports and exam scores
- [x] Mocked AI tests and live teaching-to-exam flow; session deletion verified
- [ ] Final microphone capture in the owner's browser (requires microphone permission and a real speech service)
- [x] Owner choices: keep only uploaded text; live checks every third teacher message
