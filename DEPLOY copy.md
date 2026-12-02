# Put ShowUp online (for the 50-user pilot)

ShowUp is one small Python program with no packages to install. It stores everything (accounts, check-ins, proof photos) in one folder. To host it you need a server that keeps that folder between restarts. The steps below use **Render**, which has the simplest dashboard. It costs about **$7 a month** (Starter plan plus a 1 GB disk).

> Why not free? On Render's free plan the disk is wiped whenever the app restarts or sleeps, so every player would lose their village. Don't run the pilot on it.

## 1. Put the code on GitHub (about 5 minutes)

1. Make a free account at github.com if you don't have one.
2. Create a new **private** repository, for example `showup`.
3. Upload the contents of the `showup_game` folder: everything **except the `data` folder**, which holds your local test accounts and photos. The `.gitignore` file already leaves `data/` out if you use git:

```bash
cd ~/Desktop/habit-app/showup_game
git init && git add . && git commit -m "ShowUp pilot"
git remote add origin https://github.com/YOUR-NAME/showup.git
git push -u origin main
```

## 2. Deploy on Render (about 5 minutes)

1. Sign up at render.com with your GitHub account.
2. Click **New → Blueprint** and pick your `showup` repository. Render reads `render.yaml` and sets up a web service with a 1 GB disk at `/data`.
3. When it asks for `ANTHROPIC_API_KEY`, paste your Anthropic API key to turn on AI photo checking. If you leave it empty, the app runs in demo mode and accepts any new photo.
4. Click **Apply**. After a few minutes you get a link like `https://showup-xxxx.onrender.com`.

## 3. Check it before you invite anyone

- Open the link on your phone. Create an account and go through the 3 sign-up screens.
- Do one check-in with a **real photo** and one with a **focus timer**.
- If you set the API key, try a photo that doesn't match the habit (for example, a photo of your shoe for "Read"). It should be rejected. **This AI check has never been tested against the real API, so do this before the pilot.**
- Add it to your home screen: in Safari, **Share → Add to Home Screen**; in Chrome on Android, **menu → Install app**. It then opens like a normal app, with the panda icon.

## 4. Invite the pilot users

Share the link, or a QR code of it, in your class chat. Everyone who signs up gets the simple step-by-step version.

## Settings

| Setting | For the pilot | Notes |
|---|---|---|
| `TEST_MODE` | **leave unset** | `1` unlocks everything, shows the "+1 show-up day" button and makes timers 60x faster. For demos only. |
| `GAME_SPEED` | `12` | How fast animals spawn and build. |
| `TZ_OFFSET_HOURS` | `7` | When the day rolls over (Bangkok time). |
| `ANTHROPIC_API_KEY` | your key | AI photo checks. Without it, any new photo is accepted. |

## Push notifications

- They work once the app is on **HTTPS** (Render gives you that). On a computer over plain http they are switched off.
- **iPhone:** notifications only work after **Share, then Add to Home Screen**, opening ShowUp from the home screen, and turning them on in the Me tab (iOS 16.4 or newer). **Android (Chrome):** they work right in the browser.
- The server creates its push key the first time it starts and keeps it in `data/vapid.json` (on Render, on the persistent disk). Don't delete it, or everyone has to turn notifications on again. Never commit it.
- Optional setting `VAPID_SUBJECT`: a contact for the push services, such as `mailto:team@yourdomain.com`. The default is a placeholder address.
- What gets sent: a friend's first check-in of the day, replies to your posts, habit reminders at their time, and "your weekly review is ready" on Monday at 9:00. Each person can switch any of these off in the Me tab.

## Limits to know about

- **One server and one data file.** That's fine for 50 to a few hundred users, not thousands.
- **Back up the data.** Render takes daily snapshots of paid disks. You can also download `/data/showup.db` from the Render shell before big changes.
- **No password reset.** If someone forgets their password, you'd have to reset it by hand.

## Other hosts

The included `Dockerfile` also runs on **Railway** or **Fly.io**. Mount a persistent volume at `/data`, set the same settings, and point the health check at `/healthz`.
