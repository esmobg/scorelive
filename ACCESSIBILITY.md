# Accessibility statement — ScoreLive

ScoreLive aims for **WCAG 2.2 Level AAA** on the discover, organizer, and public tournament pages. This is a target, not a conformance claim.

## What we ship

| Area | Approach |
| --- | --- |
| Language | Document `lang` switches with the BG/EN locale toggle (`bg` / `en`) |
| Skip link | Localized skip link jumps to `#main-content` |
| Landmarks | `header`, `nav`, `main`, `footer`; labelled sections |
| Focus | Visible 3px accent outline; focus order follows visual order |
| Contrast | Body text tokens target ≥ 7:1 (`--tf-ink` on mist/foam backgrounds) |
| Controls | Native `<button>` / `<a>` / labelled inputs; ≥44px touch targets on primary actions and tabs |
| Tables | Standings use `<table>` with column headers |
| Live updates | Score saves, public score refreshes, and logo upload errors use polite live regions |
| Motion | Decorative hero motion disabled under `prefers-reduced-motion` |
| Team identity | Flags include ISO code + country name in `aria-label` (not color alone); logos use team-name alt text |
| Keyboard | Create tournament, add teams (country + logo), generate fixtures, and score entry are keyboard operable |

## Checklist (manual)

- [ ] Tab from browser chrome reaches skip link, then header, then main
- [ ] Create tournament form shows errors in a `role="alert"` region
- [ ] Score entry errors are announced; successful saves update the live region
- [ ] Logo upload failures announce via `aria-live`
- [ ] Locale toggle updates visible copy and `html[lang]`
- [ ] Bracket and match lists are reachable without a pointer
- [ ] Zoom to 200% — content reflows without horizontal page scroll (bracket may scroll locally)

## Real screen reader checks (manual)

Record a pass only when the scenario has been run with the named screen reader
on that platform. Automated browser assertions of roles, names, live regions,
and focus order do not verify what a screen reader speaks.

| Screen reader | Platform and browser | Navigation | Public summary / save / network failure |
| --- | --- | --- | --- |
| Orca 48.1 | Debian 13 + Firefox ESR 153.5.1 | Browse by heading; Tab and Shift+Tab in the form | Read; two live changes each announced once / Announced / Announced |
| JAWS | Windows + Chrome | Virtual PC Cursor and headings; Tab and Shift+Tab in the form | Pending / Pending / Pending |
| NVDA | Windows + Firefox | Browse mode and headings; Tab and Shift+Tab in the form | Pending / Pending / Pending |
| VoiceOver | iPhone + Safari | Headings rotor; swipe right/left, double-tap to activate | Pending / Pending / Pending |
| TalkBack | Android + Chrome | Headings reading control; swipe right/left, double-tap to activate | Pending / Pending / Pending |

**Setup:** Use a local or preview build and a synthetic tournament only, with a
completed match and a second playable fixture. Use a test organizer account in
one session and the public tournament URL in a separate signed-out session.
Record the build, date, exact OS/browser/screen-reader versions, locale, and
any expected/actual announcement or focus difference.

1. **Public summary:** Without a mouse, navigate by heading to the latest score
   and next match. Both teams and the score are intelligible and read in the
   correct order. Leave the viewer on this page and submit a score from the
   organizer session. The summary reflects the change without reloading; an
   announcement is audible and does not steal focus or repeat on unchanged polls.
2. **Organizer save:** Use Tab and keyboard activation on desktop, or swipe and
   double-tap on mobile, to find the named score inputs, enter a valid score,
   and save. Hear the success status. From the save action, the nearby outcome
   receives focus without jumping back to the page start; Tab from the outcome
   returns to Save correction. Continue normally without a keyboard trap.
   Reload to confirm the synthetic result persisted.
3. **Network failure:** With the form loaded and a different score draft
   entered, temporarily disconnect the organizer device before submitting
   (disable Wi-Fi and cellular on mobile, then return to the same tab). Hear
   the failure, not success; the error remains discoverable beside Save and
   the draft is retained. Navigate back to Save, reconnect, and retry. Confirm
   that the success state replaces the error and the saved value persists.

## Known MVP limits

- Knockout draws are rejected (must pick a winner) — communicated as an inline alert
- Demo edits live only in `localStorage`. Registered organizers’ tournaments sync to the database; write access is enforced by the API.
- Built-in demo admin is local/e2e only unless `DEMO_ADMIN_ENABLED=true` on the deployment
- Team logos accept raster images only (PNG/JPEG/WebP) — SVG uploads are rejected
- Third-party browser extensions may affect focus order
- Flag glyphs depend on OS emoji fonts; ISO code remains the non-color cue

## Feedback

File an issue in the repository describing the page, assistive tech, and expected vs actual behavior.
