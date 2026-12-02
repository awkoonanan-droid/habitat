# HABITat (formerly ShowUp)

A habit journal with friends, wrapped in a cosy farm game. Do up to two habits a day, earn tokens and egg stripes, hatch animals from the bushes, and grow a farm in the forest. Skip days and your pet gets sad and your crops wilt; come back and everything bounces back at once.

No dependencies: Python 3 standard library only.

## Run it

```bash
cd showup_game
python3 server.py            # http://localhost:8765
```

Open the URL on your phone (same Wi-Fi: `http://<your-computer-ip>:8765`). Register, add a habit, take a photo.

## Settings (environment variables)

| Variable | Default | What it does |
|---|---|---|
| `PORT` | 8765 | Port |
| `GAME_SPEED` | 12 | One real hour = 12 game hours (animals spawn every 10 real minutes). 1 = real time. 60 = fast demo. |
| `INCOME_BOOST` | 1 | Multiplies Market/Bank income (used by tests) |
| `TZ_OFFSET_HOURS` | 7 | Day rollover timezone (Bangkok) |
| `ANTHROPIC_API_KEY` | unset | Turns on AI photo verification. Unset = **demo mode**: any new photo is accepted. |
| `VERIFY_MODEL` | claude-haiku-5-5 | Model used for verification |
| `SHOWUP_DATA` | ./data | SQLite file and saved proof photos |

Demo example: `GAME_SPEED=120 python3 server.py`

## Tests

```bash
../marketing/.venv/bin/python tests/test_api.py   # 171 checks on the API
```

## HABITat: the farm game (current design for new sign-ups)

**Sign-up:** username, password, email, age range, gender, and a profile face (3 dogs, 3 cats; changeable in Me). Then pick an egg: it hatches straight away into your first pet (Common), you name it, and pick a habit.

**Core loop (numbers live at the top of the farm section in `server.py`):**

| Thing | Rule |
|---|---|
| Habits | Max **2** |
| Finish a habit | **10 tokens** (+1 per Sunflower), then choose **Keep** or **Double or nothing** (50/50: 20 or 0) every time. Plus **1 stripe** on your egg |
| Log yesterday (late) | 5 tokens and a stripe |
| Eggs | Shown as a shadow that gains coloured stripes. **3 stripes** = pick 1 of **5 bushes**; each hides an egg (Common 62%, Rare 28%, Epic 8%, Legendary 2%). After you pick you see what the others hid. Safety net: a Rare within 5 eggs, an Epic within 15 |
| Tokens and eggs | Tokens can never buy or speed up eggs. Only habits hatch animals. Tokens can't be bought |
| Bonuses | Weekly goal met: +20 (+15 with a Beehive). Whole group shows up the same day: +5 each. Come back after 2+ days: +15 with a Pumpkin patch |

**Shop (tokens buy plants that do things):** Lavender 40 (+0.5/day, up to 4), Apple tree 60 (+1 pet treat/day, up to 3), Sunflowers 80 (+1 token per habit, up to 2), Scarecrow 100 (lost a double-or-nothing? 5 back, once a day), Sprinkler 120 (crops last a day longer), Beehive 150 (+15 on weekly goal), Pumpkin patch 200 (+15 comeback bonus), Greenhouse 300 (crops never die), Windmill 500 (+5/day). A typical player (one habit a day, keeping tokens) can afford their first Lavender on day 4 and could save up for the Windmill in about 5 to 6 weeks (about 90 tokens a week with the weekly bonus).

**Missing days:**

| Days missed | What happens |
|---|---|
| 1 | Pet is a little sad |
| 2 | Pet is sad, the egg loses one stripe (once per absence, never below zero), crops wilt |
| 3 | Pet cries, crops die (they earn nothing while dead) |
| 4 | Pet is lonely (rain cloud over it) |
| 5+ | Pet is deeply sad (grey, curled up asleep) |
| Come back | One check-in and the pet is happy again and the crops revive right away |

**Farm:** one top-down forest farm (the original pixel map: pond, winding path, trees) with a red barn in the middle. Plants are placed automatically in open plots around the barn. Your animals wander around; tap one for its card. Friends in your group have signposts at the edge: tap to visit their farm (read-only). On days a friend does a habit, their pet walks onto your farm with a name tag. The farm has its own clock: 10 real minutes is one farm day (5 minutes of day, 6 AM to 6 PM, then 5 minutes of night). Everyone shares the same clock. The pill at the bottom of the map shows the farm time and a countdown to night or sunrise. Daytime has butterflies, birds, drifting leaves, ducks and jumping fish; evening turns golden; at night the map goes dark blue, the barn windows and path lamps glow, fireflies come out and the animals fall asleep (9 PM to 5 AM).

**Collection:** 19 animals can hatch today; the collection shows 108 slots, with the rest as "soon" silhouettes by rarity.

**Look:** minimal and calm: a deep navy theme with frosted-glass panels, a soft periwinkle accent, gold only for tokens, Inter type and a pixel wordmark. Home puts the farm first, full width, with small glass labels (farm name, + Shop, Invite); below are Today, friends and the feed.

**Hidden for now (still in the code):** the emoji picker and photo/focus-timer proof on the check-in sheet, the extra reaction emojis (posts show a heart, plus any reaction someone already used), and the Total and Focus time tiles on a habit page.

**Tutorials:** a short spotlight tour the first time you open each tab (Home, Today, Explore, Me), and "Replay the tour" under the ? button.

**Still part of the app:** check-in sheet (did it / skipped, mood, emoji, note, photo or focus-timer proof, who can see it), friends feed with reactions and replies, Explore (public posts with hide/report/block), web push notifications (friend check-ins, replies, reminders, Monday review, 3-days-away nudge), the weekly review, habit pages with calendar, edit and journal.

**Not shown in this mode:** coins, buildings, chests, World battles, map themes and Pro (they remain for older classic accounts).

## Older design notes (before HABITat, kept for reference)

### New player flow (earlier simple mode)

Built for college students and young professionals. The habit comes first and the game is the reward.

1. **Your egg, then one question.** Pick an egg, pick a habit (7 templates or your own; 4 days a week by default), then do a 2-minute version right away. Tap the egg 3 times and it hatches: that first animal (always Rare or better) becomes your buddy, and you name it.
   - **Every show-up hatches a surprise egg:** Common, Rare, Epic or Legendary, leaning toward animals you don't have yet. Your collection (19 animals) shows from day 1.
   - **Home is your buddy and one SHOW UP button.** The buddy is happy when you've shown up, waiting when you haven't, and asleep after 2 missed days. Coins and levels stay hidden until building unlocks.
   - **Bring a friend from day 1.** Right after the first hatch you can invite a friend with a link (`/?join=CODE`). The friend sees the invite on the sign-up screen and lands in your crew.
2. **Weekly goals, not daily pressure.** Progress shows as "2 of 4 this week" and "weeks in a row". Bad day? The tiny version still counts, for half the coins. One free streak save every week, used automatically. Miss 2+ days and the animals just fall asleep until you come back.
3. **Features unlock one at a time**, counted in show-up days: building (day 2, 3 starter buildings), daily chests (day 3), all animals and homes (day 5), the World and city buildings (day 14). Crews are open from the start. Each unlock gets a celebration screen.

4. **Focus timer as proof** (10, 25 or 50 minutes, or a 2-minute tiny version). Study, reading, language and less-phone habits start with the timer, and the other habits can use it too. The server keeps the start time, so the app can be closed, and it only pays out once the time has really passed. It trusts that you were actually working.

### Your buddy and the village (earlier simple mode)

- **Look and feel:** game fonts (Lilita One for titles and buttons, Fredoka for text, Pixelify Sans for small labels; loaded from Google Fonts, with the bundled fonts as a fallback when offline), a deep-indigo theme with chunky 3D buttons, and a login screen that is a little living world (walking animals you can tap, an egg you can hatch, sky that follows the clock).
- **New animal art:** all 19 animals are drawn in code as round 24x24 pixel characters with shading, eye shine and blush, in idle, blink, happy, eating, sleeping and walking poses.
- **Buddy care:** on the home screen you can pet your buddy (tap or rub it), feed it and play ball. Every show-up gives 2 treats, and feeding costs 1. Petting raises the bond 5 times a day, feeding 3 times and playing once.
- **Bond levels 1 to 7** unlock outfits: bow, scarf, flower crown, sunglasses, party hat and crown. Tap your buddy's name to change outfits.
- **Living village:** animals walk, blink and show emotes; tap one to meet it (its name, personality and favourite snack) and pet it. The map has a pond with shimmering water, a path, trees, flowers, butterflies and drifting clouds. It follows your real clock: warm in the evening, and at night it gets dark, windows glow, fireflies come out and everyone sleeps.

## Habit tracking (simple mode)

- **Today list** (Show up tab): every habit grouped into To do, Done today, Not due today and Paused, with a progress ring, this week's day pips and a one-tap check button. Up to 5 habits.
- **Habit page** (tap a habit): week streak and best, this month's completion rate, total sessions, total focus time, this week's progress, average mood, a month calendar (done, logged late, missed) and a journal of every check-in with its mood, note, timer minutes and proof photo.
- **Edit a habit:** name, icon, schedule (days per week, or specific weekdays), reminder time, tiny version, pause and resume, delete (history stays out of the way, show-up days and animals are kept).
- **How did it go?** After each check-in you can rate it (Rough, Okay, Good, Great) and add a note; you can edit them later from the journal.
- **Log yesterday:** if you forgot to log a habit yesterday, you can add it once a week. It counts for streaks and the week, with a third of the coins and no egg.
- **Reminders** show at the habit's time while the app is open (and as a system notification if allowed). Notifications to a closed app need web push, which is not set up yet.

To put it online, see [DEPLOY.md](DEPLOY.md).

Accounts made before this change (and the API tests) keep the full classic game. Start with `TEST_MODE=1` to unlock every building level and show a "+1 show-up day" button for demos.

## How the game works (what players do)

1. **Show up.** Add a habit, take a proof photo. You get coins, a chest and a new animal. Streak = army power.
2. **Build.** Coins buy buildings (21 kinds). Animal spots spawn animals (7 species), homes add room, city buildings (hospital, police, school, library, market, barracks, watchtower, bank, palace, statue) are built by your animals on their own. Market and Bank earn coins while you are away; collect them after you show up.
3. **Defend and conquer.** Attack rival clans for land (1 a day, needs your own show-up). Join a crew to set the coin value together and build the Great Wall.

A 12-step **quest path** guides new players (habit, show up, grove, civic building, crew, 3-day streak, attack, 10 animals, market, 3 species, 7-day streak, palace). The home screen always shows one "do this next" card.

Retention mechanics built in: daily chest (random tier), streak milestone bonuses (3, 7, 14, 30, 60, 100 days), Streak Shields, streak-ending countdown, species collection with silhouettes, level unlocks, passive income that needs a show-up to collect, rush button (coin sink), land purchases.

## What is built and tested

- API: 73 automated checks (`tests/test_api.py`)
- Browser, phone size: register, intro slides, quest path, photo check-in, chest opening, one-tap build, rush, world, crew
- Players: accounts, 2 habits (3 at level 10), crews of up to 5, proof photos visible to crewmates only

## What is NOT done or NOT verified

- **AI verification is untested against the real API.** Only demo mode was run. Test it with a real key before trusting it.
- **Not online yet.** It runs on your computer. For real multiplayer, host it somewhere with HTTPS (any small VPS or a service that runs Python).
- **The opponents are bots** (Sleepy Sloths, Owl Order, Tiger Tribe, Red Fox Clan) until real players sign up.
- No rate limiting and no password reset. Email is collected at sign-up but nothing sends email yet.
- **The farm numbers are a first guess.** They were tuned on paper (about 4 days to the first plant, 5 to 6 weeks of saving for the Windmill) and need checking with real players.
- **Engagement is designed, not proven.** The loops (chests, streaks, shields, quests) follow common habit-game patterns, but whether they hold people for weeks needs testing with real users.
- Streak Shield only covers a single missed day, and only if you open the app or check in the next day.
- No crew-vs-crew wars, no boosts or guild pages from the concept art.
- Animals are drawn in the browser; their positions are not shared between players.
- Photo proof can be faked by a determined user (e.g. a photo of a screen). The AI check raises the cost but isn't proof.
- Plain HTTP on localhost; do not put real passwords you reuse elsewhere into a server without HTTPS.
