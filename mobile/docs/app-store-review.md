# App Store submission: Forooms

What to paste into App Store Connect when submitting Forooms for review, and why.
Keep this in step with the app: when sign-in, data or moderation changes, update it.

## 1. Before you submit

- [ ] Create the **review account** on the live app (not a local one):
      sign up with an email address you control, set a password, finish onboarding,
      follow a couple of people and join a forum so the reviewer sees a lived-in app.
- [ ] Make sure email codes work on the live server (Resend key + verified forooms.co),
      or the reviewer can only use the password.
- [ ] Post a few real conversations and keep one or two forums active.
- [ ] Decide on the kids area (see §5) before the first public review.

## 2. App Review Information → Sign-in required

```
Username: <review account email>
Password: <review account password>
```

## 3. App Review Information → Notes

```
Forooms is a community app for real conversations: people post thoughts,
questions, polls and voice notes on 20 topics, reply to each other, and talk
in forums (group chat channels) and one-to-one rooms.

Signing in
- Use the demo account above (email + password).
- New accounts sign up with a phone number (Ghana, SMS code) or an email
  address (email code). Phone codes only reach Ghanaian numbers, so please
  use the email account for review.

User-generated content (Guideline 1.2)
- Every post, reply, message and profile is screened automatically when it is
  published; anything flagged is held and reviewed by our moderation team.
- Anyone can report a post, reply, message or person (the "•••" menu on a post,
  or a long press on a message), and can block or mute people and topics
  (Settings → Privacy and safety, Blocked members, Muted topics).
- Our community guidelines and terms are linked from sign-up and Settings, and
  people agree to them before creating an account.
- Reports are reviewed by staff, who can remove content and restrict accounts.

Account deletion (Guideline 5.1.1(v))
- Settings → Delete account. The account is deleted immediately: personal
  details (name, contact details, birthday), photos, saved posts, linked
  sign-ins and devices are erased, and the person's posts are removed.
  Safety records (reports) are kept as the law allows.

Notifications
- Optional. The app asks during onboarding and explains what we send
  (replies, new followers, activity in your forums).

Contact: <your support email>
```

## 4. App Privacy (the "nutrition label")

Tracking: **No**. Forooms does not track people across other companies' apps or
websites and has no ad SDKs.

Data collected, all **linked to the person**, none used for tracking:

| Apple category | What it is in Forooms | Purposes |
|---|---|---|
| Contact Info → Name | Display name | App Functionality |
| Contact Info → Email Address | Email sign-up and codes | App Functionality |
| Contact Info → Phone Number | Phone sign-up and SMS codes | App Functionality |
| User Content → Photos or Videos | Profile, forum, channel and post photos | App Functionality |
| User Content → Audio Data | Voice notes and voice replies | App Functionality |
| User Content → Other User Content | Posts, replies, messages, bio | App Functionality |
| Identifiers → User ID | Account id | App Functionality |
| Usage Data → Product Interaction | What people open, like and reply to (shapes their feed; counted in our own growth numbers) | App Functionality, Analytics |
| Other Data | Birthday (for age rules) | App Functionality |

Not collected: location, contacts, health, financial info, browsing history,
search history outside the app, sensitive info, device ID for tracking.

## 5. Age rating and the kids area

- The questionnaire will ask about **user-generated content and unrestricted
  messaging**; answer Yes. Expect a 13+ or higher rating with UGC.
- The app has a separate area for **children under 13** that needs a parent's
  approval. A general-audience app with an under-13 area gets extra scrutiny
  (COPPA, Kids category rules, Guideline 1.3/5.1.4). Simplest for a first
  release: keep kids sign-up closed (in production it stays closed while
  `CONSENT_PROVIDER=email`, the default) and answer the rating questions for
  13 and over. Open it later, after a privacy review.

## 6. Export compliance

Already answered in the build (`usesNonExemptEncryption: false`): Forooms only
uses standard HTTPS.

## 7. Before turning Sign in with Apple back on

It's hidden (`APPLE_SIGN_IN = false` in `src/components/auth-flow.tsx`).
Apple requires that deleting an account also revokes the Sign in with Apple
link. Build that first (exchange Apple's authorization code at sign-in, keep the
refresh token, call Apple's revoke endpoint on deletion), then flip the switch.
