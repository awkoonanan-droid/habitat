"""End-to-end API test. Starts the server on a temp data dir with fast game time. Run: ../../marketing/.venv/bin/python tests/test_api.py"""
import os, sys, json, time, subprocess, tempfile, urllib.request, urllib.error, io, base64, random
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PORT = 8799
tmp = tempfile.mkdtemp()
env = dict(os.environ, PORT=str(PORT), SHOWUP_DATA=tmp, GAME_SPEED="7200", INCOME_BOOST="7200", ANTHROPIC_API_KEY="", PUSH_ALLOW_HTTP="1", REMINDER_EVERY="0.5")
# a fake push service (like Google's or Apple's) that records what the server sends it
import threading, http.server
PUSHED = []
class FakePush(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        PUSHED.append({"path": self.path, "auth": self.headers.get("Authorization", ""), "ttl": self.headers.get("TTL")}); self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.send_response(410 if self.path.endswith("gone") else 201); self.end_headers()
    def log_message(self, *a): pass
threading.Thread(target=http.server.HTTPServer(("127.0.0.1", 8797), FakePush).serve_forever, daemon=True).start()
srv = subprocess.Popen([sys.executable, os.path.join(ROOT, "server.py")], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
time.sleep(1.5)
def call(method, path, body=None, tok=None):
    req = urllib.request.Request("http://localhost:%d%s" % (PORT, path), data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + tok} if tok else {})})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def photo(seed):
    r = random.Random(seed); im = Image.new("RGB", (320, 240))
    px = im.load()
    for x in range(320):
        for y in range(240): px[x, y] = (r.randrange(256), (x * 3) % 256, (y * 5 + seed) % 256)
    b = io.BytesIO(); im.save(b, "JPEG", quality=80); return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
ok = fail = 0
def check(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1; print("PASS", name)
    else: fail += 1; print("FAIL", name, extra)
try:
    s, r = call("POST", "/api/register", {"username": "boom", "password": "secret1"}); check("register", s == 200 and "token" in r, r); A = r["token"]
    s, r = call("POST", "/api/register", {"username": "boom", "password": "secret1"}); check("duplicate username rejected", s == 409)
    s, r = call("POST", "/api/register", {"username": "mai", "password": "secret1"}); B = r["token"]
    s, r = call("POST", "/api/login", {"username": "boom", "password": "wrong"}); check("bad password rejected", s == 401)
    s, st = call("GET", "/api/state", tok=A); check("state loads", s == 200 and st["user"]["coins"] == 150 and st["user"]["streak"] == 0)
    s, st = call("GET", "/api/state"); check("state needs auth", s == 401)
    s, st = call("POST", "/api/habit", {"name": "Gym visit", "icon": "gym"}, A); check("create habit", s == 200 and len(st["habits"]) == 1); hid = st["habits"][0]["id"]
    call("POST", "/api/habit", {"name": "Study sprint", "icon": "book"}, A)
    s, r = call("POST", "/api/habit", {"name": "Third", "icon": "walk"}, A); check("third habit blocked before level 10", s == 400)
    s, r = call("POST", "/api/checkin", {"habit_id": hid, "image": "data:image/jpeg;base64," + base64.b64encode(b"nope").decode()}, A); check("fake photo rejected", s == 200 and r["ok"] is False)
    p1 = photo(1); s, r = call("POST", "/api/checkin", {"habit_id": hid, "image": p1}, A)
    check("check-in awards coins", s == 200 and r["ok"] and r["coins"] == 51 and r["state"]["user"]["coins"] == 150 + 51 + 20 + 50 and r["state"]["user"]["streak"] == 1, r if s != 200 else r.get("coins"))
    s, r = call("POST", "/api/checkin", {"habit_id": hid, "image": photo(2)}, A); check("second check-in same day blocked", s == 409)
    st2 = call("GET", "/api/state", tok=A)[1]; hid2 = st2["habits"][1]["id"]
    s, r = call("POST", "/api/checkin", {"habit_id": hid2, "image": p1}, A); check("reused photo blocked", s == 409)
    s, r = call("POST", "/api/checkin", {"habit_id": hid2, "image": photo(3)}, A); check("second habit ok", s == 200 and r["ok"])
    st = r["state"]; check("level/animals grow", st["village"]["pop"] == 4, st["village"]["animals"])
    s, st = call("POST", "/api/build", {"kind": "grove", "x": 2, "y": 2}, A); check("build grove costs coins", s == 200 and st["user"]["coins"] == 150 + 102 + 70 - 120 + 40, st["user"]["coins"] if s == 200 else st)
    s, r = call("POST", "/api/build", {"kind": "grove", "x": 2, "y": 2}, A); check("tile taken blocked", s == 400)
    s, r = call("POST", "/api/build", {"kind": "palace", "x": 3, "y": 3}, A); check("palace locked at level 1", s == 400)
    s, st = call("POST", "/api/build", {"kind": "police", "x": 6, "y": 6}, A); check("civic goes to queue", s == 200 and len(st["village"]["queue"]) == 1, st["village"] if s == 200 else st)
    time.sleep(3.5)  # 3.5s real = 7 game hours at speed 7200
    st = call("GET", "/api/state", tok=A)[1]
    check("animals spawn over time", st["village"]["animals"]["panda"] > 4, st["village"]["animals"])
    check("animals auto-build police station", len(st["village"]["queue"]) == 0 and any(b["kind"] == "police" for b in st["village"]["buildings"]), st["village"]["queue"])
    check("power counts police + streak", st["user"]["power"] >= 10 + 20, st["user"]["power"])
    # crew
    s, r = call("POST", "/api/crew/create", {"name": "Night Owls"}, A); check("create crew", s == 200 and r["crew"]["name"] == "Night Owls"); code = r["crew"]["code"]
    s, r = call("POST", "/api/crew/join", {"code": code}, B); check("join crew", s == 200 and len(r["crew"]["members"]) == 2)
    call("POST", "/api/crew/vote", {"value": 30}, A); s, r = call("POST", "/api/crew/vote", {"value": 80}, B)
    check("median crew value", r["crew"]["value"] == 55 and r["crew"]["votes"] == 2, r["crew"]["value"])
    s, r = call("POST", "/api/crew/nudge", {"user": r["crew"]["members"][1]["id"]}, A); check("nudge", s == 200)
    sb = call("GET", "/api/state", tok=B)[1]; check("nudge arrives as event", any(e["kind"] == "nudge" for e in sb["events"]))
    s, r = call("POST", "/api/crew/contribute", {"amount": 30}, A); check("contribute to vault", s == 200 and r["crew"]["vault"] == 30)
    s, r = call("POST", "/api/habit", {"name": "Walk", "icon": "walk"}, B); hb = r["habits"][0]["id"]
    s, r = call("POST", "/api/checkin", {"habit_id": hb, "image": photo(9)}, B); check("reward uses crew median", s == 200 and r["coins"] == round(55 * 1.02), r.get("coins"))
    s, r = call("GET", "/api/crew", tok=A); feed = r["crew"]["feed"]; ref = next(e["ref"] for e in feed if e["kind"] == "checkin")
    req = urllib.request.Request("http://localhost:%d/api/proof/%d" % (PORT, ref), headers={"Authorization": "Bearer " + A}); data = urllib.request.urlopen(req).read()
    check("crew can see proof photo", data[:3] == b"\xff\xd8\xff")
    s, r = call("POST", "/api/register", {"username": "outsider", "password": "secret1"}); C = r["token"]
    req = urllib.request.Request("http://localhost:%d/api/proof/%d" % (PORT, ref), headers={"Authorization": "Bearer " + C})
    try: urllib.request.urlopen(req); blocked = False
    except urllib.error.HTTPError as e: blocked = e.code == 403
    check("outsider cannot see proof", blocked)
    # world + attack
    s, w = call("GET", "/api/world", tok=A); check("world lists players + bots", s == 200 and len(w["players"]) >= 7 and w["can_attack"], w.get("reason"))
    sloth = next(p for p in w["players"] if p["username"] == "Sleepy Sloths"); fox = next(p for p in w["players"] if p["username"] == "Red Fox Clan")
    check("win chance is higher vs weak bot", sloth["win_chance"] > fox["win_chance"], (sloth["win_chance"], fox["win_chance"]))
    s, r = call("POST", "/api/attack", {"target": sloth["id"]}, A); check("attack resolves", s == 200 and "won" in r, r)
    s, r = call("POST", "/api/attack", {"target": fox["id"]}, A); check("one attack per day", s == 400)
    s, r = call("POST", "/api/attack", {"target": sloth["id"]}, C); check("must show up to attack", s == 400)
    # ---- gamification layer
    import sqlite3; from datetime import datetime, timedelta, timezone
    dbx = sqlite3.connect(os.path.join(tmp, "showup.db")); today = (datetime.now(timezone.utc) + timedelta(hours=7)).date()
    s, r = call("POST", "/api/register", {"username": "dana", "password": "secret1"}); D = r["token"]
    s, st = call("GET", "/api/state", tok=D); check("journey starts at step 1", st["journey"]["index"] == 0 and st["journey"]["steps"][0]["id"] == "habit" and not st["journey"]["done"])
    s, st = call("POST", "/api/habit", {"name": "Gym", "icon": "gym"}, D); check("journey advances after habit", st["journey"]["index"] == 1 and st["user"]["coins"] == 170, st["journey"]["index"])
    hd = st["habits"][0]["id"]
    s, r = call("POST", "/api/chest/open", {}, D); check("no chest before showing up", s == 400)
    s, r = call("POST", "/api/checkin", {"habit_id": hd, "image": photo(41)}, D); check("first check-in gives a chest", r["ok"] and r["state"]["user"]["chests"] == 2 and r["chest"] == 1)  # daily chest + "Show up" quest chest
    before = r["state"]["user"]["coins"]; s, r = call("POST", "/api/chest/open", {}, D)
    check("chest pays out", s == 200 and r["tier"] in ("common", "rare", "epic", "legendary") and r["state"]["user"]["coins"] == before + r["coins"] and r["state"]["user"]["chests"] == 1)
    s, st = call("POST", "/api/build", {"kind": "meadow"}, D); b = st["village"]["buildings"][-1]
    check("auto-place picks a free land tile", s == 200 and b["kind"] == "meadow" and not (b["x"] < 3 and b["y"] < 2), st if s != 200 else b)
    s, r = call("POST", "/api/build", {"kind": "meadow", "x": 0, "y": 0}, D); check("cannot build on water", s == 400)
    s, st = call("POST", "/api/build", {"kind": "police"}, D); check("civic queued", len(st["village"]["queue"]) == 1 and st["user"]["free_rush"])
    c0 = st["user"]["coins"]; s, st = call("POST", "/api/rush", {}, D)
    check("first rush is free and instant", s == 200 and not st["village"]["queue"] and st["user"]["coins"] == c0 and any(x["kind"] == "police" for x in st["village"]["buildings"]) and not st["user"]["free_rush"])
    s, r = call("POST", "/api/rush", {}, D); check("rush with empty queue blocked", s == 400)
    dbx.execute("UPDATE users SET coins=2000 WHERE username='dana'"); dbx.commit()
    s, st = call("POST", "/api/shield", {}, D); check("buy shield", s == 200 and st["user"]["shields"] == 1)
    call("POST", "/api/shield", {}, D); s, r = call("POST", "/api/shield", {}, D); check("shield cap of 2", s == 400)
    lc = call("GET", "/api/state", tok=D)[1]["user"]["land_cost"]; s, st = call("POST", "/api/land", {}, D); check("buy land", s == 200 and st["user"]["land"] == 5 and lc == 160, st["user"]["land"] if s == 200 else st)
    # level 2 via old check-ins, then market income
    uid = dbx.execute("SELECT id FROM users WHERE username='dana'").fetchone()[0]
    for i in range(5): dbx.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins) VALUES(?,?,?,?,?,?,?,?)", (uid, hd, "2020-01-%02d" % (i + 1), 0, "old%d" % i, "", "demo", 0))
    dbx.commit()
    s, st = call("POST", "/api/build", {"kind": "market"}, D); check("market unlocks at level 2", s == 200 and st["user"]["level"] >= 2, st if s != 200 else "")
    s, st = call("POST", "/api/rush", {}, D); check("paid rush costs coins", s == 200 and not st["village"]["queue"] and st["user"]["income"] == 4)
    time.sleep(1.2); s, st = call("GET", "/api/state", tok=D); check("market accrues coins", st["user"]["bank"] >= 5, st["user"]["bank"])
    c0 = st["user"]["coins"]; s, r = call("POST", "/api/collect", {}, D); check("collect after showing up", s == 200 and r["collected"] >= 5 and r["state"]["user"]["coins"] >= c0 + r["collected"])
    s, r = call("POST", "/api/register", {"username": "erin", "password": "secret1"}); E = r["token"]
    he = call("POST", "/api/habit", {"name": "Walk", "icon": "walk"}, E)[1]["habits"][0]["id"]; ue = dbx.execute("SELECT id FROM users WHERE username='erin'").fetchone()[0]
    s, r = call("POST", "/api/collect", {}, E); check("collect needs a market", s == 400)
    for k in (3, 2): dbx.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins) VALUES(?,?,?,?,?,?,?,?)", (ue, he, (today - timedelta(days=k)).isoformat(), 0, "e%d" % k, "", "demo", 0))
    dbx.execute("UPDATE users SET shields=1 WHERE id=?", (ue,)); dbx.commit()
    s, st = call("GET", "/api/state", tok=E); check("shield saves a missed day", st["user"]["streak"] == 3 and st["user"]["shields"] == 0, (st["user"]["streak"], st["user"]["shields"]))
    s, r = call("POST", "/api/checkin", {"habit_id": he, "image": photo(77)}, E); check("4-day streak milestone not yet, streak continues", r["ok"] and r["state"]["user"]["streak"] == 4)
    s, r = call("POST", "/api/register", {"username": "fay", "password": "secret1"}); F = r["token"]
    hf = call("POST", "/api/habit", {"name": "Read", "icon": "book"}, F)[1]["habits"][0]["id"]; uf = dbx.execute("SELECT id FROM users WHERE username='fay'").fetchone()[0]
    for k in (1, 2): dbx.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins) VALUES(?,?,?,?,?,?,?,?)", (uf, hf, (today - timedelta(days=k)).isoformat(), 0, "f%d" % k, "", "demo", 0))
    dbx.commit(); s, r = call("POST", "/api/checkin", {"habit_id": hf, "image": photo(88)}, F)
    check("3-day streak milestone pays bonus and extra chest", r["milestone"] and r["milestone"]["days"] == 3 and r["state"]["user"]["chests"] == 3, r["state"]["user"]["chests"])
    check("new species list available", len(r["state"]["species"]) == 19 and len(r["state"]["kinds"]) >= 33)
    # ---- simple mode (new app sign-ups): weekly goals, step-by-step unlocks, tiny version, free weekly save
    s, r = call("POST", "/api/register", {"username": "gus", "password": "secret1", "simple": True}); G = r["token"]
    st = call("GET", "/api/state", tok=G)[1]; ug = st["user"]
    check("simple: new player starts with only crews unlocked", ug["simple"] and [k for k, v in ug["unlocks"].items() if v] == ["crew"] and ug["next_unlock"]["key"] == "build" and ug["next_unlock"]["left"] == 2, ug["unlocks"])
    check("simple: empty village and an unhatched egg", st["village"]["pop"] == 0 and st["village"]["seen"] == [] and ug["pet"] == "", st["village"]["animals"])
    s, st = call("POST", "/api/pet", {"egg": 2}, G); check("simple: egg choice saved", s == 200 and st["user"]["egg"] == 2)
    check("simple: no quest path", st["journey"]["index"] == 0)
    check("simple: free weekly save given", ug["shields"] == 1)
    s, st = call("POST", "/api/habit", {"name": "Read", "icon": "read", "days_week": 3, "when": "Before bed", "tiny": "Read 1 page"}, G)
    hg = st["habits"][0]; check("simple: habit keeps weekly goal, time and tiny version", hg["days_week"] == 3 and hg["when"] == "Before bed" and hg["tiny"] == "Read 1 page" and st["user"]["week_goal"] == 3)
    s, r = call("POST", "/api/build", {"kind": "grove"}, G); check("simple: building locked on day 1", s == 400)
    s, r = call("POST", "/api/hatch/first", {}, G)
    check("farm: the game starts by hatching a basic egg, which becomes your pet", s == 200 and r["tier"] == "common" and r["state"]["user"]["pet"] == r["sp"] and r["state"]["village"]["pop"] == 1, r)
    s, r = call("POST", "/api/hatch/first", {}, G); check("farm: only one free first egg", s == 409)
    s, r = call("POST", "/api/checkin", {"habit_id": hg["id"], "image": photo(101), "tiny": True}, G)
    check("simple: very first check-in pays in full even as tiny, no chest yet", r["ok"] and not r["tiny"] and r["coins"] == 51 and r["state"]["user"]["chests"] == 0 and r["state"]["habits"][0]["week_done"] == 1, (r.get("coins"), r["state"]["user"]["chests"]))
    check("farm: a check-in gives 10 tokens to collect and one stripe, but no animal", r["new_animal"] is None and r["farm"]["reward"] == 10 and r["farm"]["stripes"] == 1 and r["state"]["user"]["unclaimed"][0]["reward"] == 10 and r["state"]["village"]["pop"] == 1, r.get("farm"))
    s, st = call("POST", "/api/pet", {"name": "  Mochi  "}, G); check("simple: name your buddy", s == 200 and st["user"]["pet_name"] == "Mochi")
    s, r2 = call("POST", "/api/pet", {"name": ""}, G); check("simple: empty pet name rejected", s == 400)
    # buddy care: treats from showing up, daily limits, bond levels
    check("care: a show-up gives 2 treats", st["user"]["treats"] == 2 and st["user"]["bond_level"] == 1, st["user"]["treats"])
    for i in range(6): s, r2 = call("POST", "/api/pet/act", {"act": "pet"}, G)
    check("care: petting raises the bond 5 times a day, then just makes it happy", s == 200 and r2["gain"] == 0 and r2["state"]["user"]["bond"] == 5 and r2["state"]["user"]["care"]["pet"] == 6, r2.get("state", {}).get("user", {}).get("bond"))
    s, r2 = call("POST", "/api/pet/act", {"act": "play"}, G); check("care: playing reaches bond level 2", r2["gain"] == 3 and r2["state"]["user"]["bond_level"] == 2 and r2["state"]["user"]["bond_into"] == 2 and r2["state"]["user"]["bond_need"] == 9, r2["state"]["user"]["bond"])
    s, r2 = call("POST", "/api/pet/act", {"act": "feed"}, G); call("POST", "/api/pet/act", {"act": "feed"}, G)
    check("care: feeding uses a treat", s == 200 and r2["gain"] == 4 and r2["state"]["user"]["treats"] == 1)
    s, r2 = call("POST", "/api/pet/act", {"act": "feed"}, G); check("care: no treats left", s == 400 and "treats" in r2["error"], r2)
    s, r2 = call("POST", "/api/pet/act", {"act": "dance"}, G); check("care: unknown action rejected", s == 400)
    ugid = dbx.execute("SELECT id FROM users WHERE username='gus'").fetchone()[0]
    dbx.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins) VALUES(?,?,?,?,?,?,?,?)", (ugid, hg["id"], (today - timedelta(days=1)).isoformat(), 0, "g1", "", "demo", 0)); dbx.commit()
    st = call("GET", "/api/state", tok=G)[1]; check("simple: building unlocks on show-up day 2", st["user"]["unlocks"]["build"] and not st["user"]["unlocks"]["chest"] and st["user"]["next_unlock"]["key"] == "chest")
    s, r = call("POST", "/api/build", {"kind": "cave"}, G); check("simple: only starter buildings at first", s == 400)
    ch0 = st["village"]["animals"]["chicken"]
    s, r = call("POST", "/api/build", {"kind": "coop"}, G); check("simple: starter building works and a chicken walks out", s == 200 and r["village"]["animals"]["chicken"] == ch0 + 1, r)
    s, r = call("POST", "/api/dev/day", {}, G); check("simple: test-only day helper is off normally", s == 404)
    # invite links: anyone can preview a crew invite before signing up, then join it
    code = call("POST", "/api/crew/create", {"name": "Mochi's crew"}, G)[1]["crew"]["code"]
    s, r = call("GET", "/api/invite/" + code.lower()); check("invite: preview works without an account", s == 200 and r["by"] == "gus" and r["crew"] == "Mochi's crew" and r["members"] == 1, r)
    s, r = call("GET", "/api/invite/NOPE00"); check("invite: bad code says so", s == 404)
    # ---- focus timer as proof
    s, r = call("POST", "/api/register", {"username": "hana", "password": "secret1", "simple": True}); Hh = r["token"]
    hh = call("POST", "/api/habit", {"name": "Study", "icon": "book", "days_week": 4}, Hh)[1]["habits"][0]["id"]
    s, r = call("POST", "/api/timer/start", {"habit_id": hh, "minutes": 7}, Hh); check("timer: odd lengths rejected", s == 400)
    s, st = call("POST", "/api/timer/start", {"habit_id": hh, "minutes": 25}, Hh); tid = st["timer"]["id"]
    check("timer: starts and shows time left", s == 200 and st["timer"]["minutes"] == 25 and st["timer"]["left"] > 1490)
    s, r = call("POST", "/api/checkin", {"habit_id": hh, "timer": tid}, Hh); check("timer: can't claim early", s == 400 and "left" in r.get("error", ""), r)
    dbx.execute("UPDATE timers SET started=started-1500 WHERE id=?", (tid,)); dbx.commit()
    s, r = call("POST", "/api/checkin", {"habit_id": hh, "timer": tid}, Hh)
    check("timer: finished timer counts as a show-up, full coins", s == 200 and r["ok"] and r["mode"] == "timer" and not r["tiny"] and r["coins"] == 51 and r["state"]["timer"] is None, r)
    s, r = call("POST", "/api/checkin", {"habit_id": hh, "timer": tid}, Hh); check("timer: can't reuse a timer", s == 409)
    hh2 = call("POST", "/api/habit", {"name": "Read", "icon": "read", "days_week": 3}, Hh)[1]["habits"][1]["id"]
    tid2 = call("POST", "/api/timer/start", {"habit_id": hh2, "minutes": 2}, Hh)[1]["timer"]["id"]
    dbx.execute("UPDATE timers SET started=started-130 WHERE id=?", (tid2,)); dbx.commit()
    s, r = call("POST", "/api/checkin", {"habit_id": hh2, "timer": tid2}, Hh); check("timer: 2-minute tiny timer counts for half coins", s == 200 and r["tiny"] and r["coins"] == 25, r)
    check("farm: the second habit adds a second stripe", r["new_animal"] is None and r["farm"]["stripes"] == 2 and not r["farm"]["egg_ready"], r.get("farm"))
    s, st = call("GET", "/api/state", tok=Hh); check("timer: state ok after timer check-ins, no proof photo needed", s == 200 and all(h["done_today"] for h in st["habits"]))
    # ---- core habit tracking: edit, schedule, detail stats, mood and notes, log yesterday, pause, delete, 5 habits
    s, st = call("POST", "/api/habit/edit", {"id": hh, "name": "Deep study", "days_mask": 1 | 4 | 16, "remind": "20:00", "tiny": "Open notes"}, Hh)
    he = next(h for h in st["habits"] if h["id"] == hh)
    check("habit: edit name, specific weekdays and reminder", s == 200 and he["name"] == "Deep study" and he["days_mask"] == 21 and he["days_week"] == 3 and he["remind"] == "20:00", he)
    s, r = call("POST", "/api/habit/edit", {"id": hh, "remind": "25:99"}, Hh); check("habit: bad reminder time rejected", s == 400)
    s, d = call("GET", "/api/habit/%d" % hh, tok=Hh)
    check("habit: detail has stats and a journal", s == 200 and d["stats"]["sessions"] == 1 and d["stats"]["minutes"] == 25 and len(d["entries"]) == 1 and d["stats"]["month_rate"] > 0, d.get("stats"))
    s, r = call("POST", "/api/checkin/mood", {"id": d["entries"][0]["id"], "mood": 4, "note": "Finished chapter 3"}, Hh)
    d = call("GET", "/api/habit/%d" % hh, tok=Hh)[1]; check("habit: mood and note saved on a check-in", s == 200 and d["entries"][0]["mood"] == 4 and d["entries"][0]["note"] == "Finished chapter 3" and d["stats"]["avg_mood"] == 4)
    s, r = call("POST", "/api/checkin/late", {"habit_id": hh2}, Hh); check("late: can't log yesterday for a habit made today", s == 400)
    dbx.execute("UPDATE habits SET created=created-3*86400 WHERE id IN (?,?)", (hh, hh2)); dbx.commit()
    st = call("GET", "/api/state", tok=Hh)[1]; check("late: offered once the habit existed yesterday", all(h["late_ok"] for h in st["habits"]))
    s, r = call("POST", "/api/checkin/late", {"habit_id": hh2, "mood": 2}, Hh)
    check("late: logging yesterday counts, fewer coins, no egg", s == 200 and r["coins"] < 25 and "new_animal" not in r and next(h for h in r["state"]["habits"] if h["id"] == hh2)["week_done"] >= 1, r)
    s, r = call("POST", "/api/checkin/late", {"habit_id": hh}, Hh); check("late: only once a week", s == 400)
    s, r = call("POST", "/api/habit", {"name": "Walk", "icon": "walk"}, Hh); check("habit: two habits at most", s == 400 and call("GET", "/api/state", tok=Hh)[1]["max_habits"] == 2)
    hw = hh2
    s, st = call("POST", "/api/habit/edit", {"id": hw, "paused": True}, Hh); pw = next(h for h in st["habits"] if h["id"] == hw)
    check("habit: paused habit is not due", pw["paused"] and not pw["due_today"])
    s, r = call("POST", "/api/checkin", {"habit_id": hw, "image": photo(202)}, Hh); check("habit: paused habit can't be checked in", s == 400)
    s, st = call("POST", "/api/habit/delete", {"id": hw}, Hh); check("habit: delete removes it from the list", s == 200 and len(st["habits"]) == 1 and all(h["id"] != hw for h in st["habits"]))
    s, r = call("GET", "/api/habit/%d" % hw, tok=Hh); check("habit: deleted habit's page is gone", s == 404)
    # ---- social check-ins: plain check, mood + sticker + note, audience, skip, feeds, reactions, replies, moderation
    def mk(name):
        t = call("POST", "/api/register", {"username": name, "password": "secret1", "simple": True})[1]["token"]
        return t, call("POST", "/api/habit", {"name": "Drink water", "icon": "water"}, t)[1]["habits"][0]["id"]
    Ta, ha = mk("ana"); Tb, hb2 = mk("ben"); Tc, hc = mk("cat")
    code = call("POST", "/api/crew/create", {"name": "Dorm 4"}, Ta)[1]["crew"]["code"]; call("POST", "/api/crew/join", {"code": code}, Tb)
    s, r = call("POST", "/api/checkin", {"habit_id": ha, "mood": 5, "sticker": "\U0001F4A7abc", "note": "2 litres!", "audience": "friends"}, Ta)
    check("social: plain check-in needs no proof in the simple app", s == 200 and r["ok"] and r["mode"] == "check" and not r["verified"] and r["farm"], r)
    s, f = call("GET", "/api/feed/friends", tok=Tb); it = f["items"][0] if f.get("items") else {}
    check("social: friend sees the post with mood, emoji sticker (text stripped) and note", s == 200 and it.get("mood") == 5 and it.get("sticker") == "\U0001F4A7" and it.get("note") == "2 litres!" and it["user"]["name"] == "ana", it)
    s, f = call("GET", "/api/feed/friends", tok=Tc); check("social: outsider doesn't see a friends-only post", s == 200 and not any(i["user"]["name"] == "ana" for i in f["items"]))
    s, f = call("GET", "/api/feed/public", tok=Tc); check("social: friends-only post isn't public", not any(i["user"]["name"] == "ana" for i in f["items"]))
    s, r = call("POST", "/api/react", {"key": it["key"], "emoji": "\U0001F525"}, Tb); check("social: friend reacts", s == 200 and r["item"]["reactions"].get("\U0001F525") == 1 and r["item"]["my_reactions"] == ["\U0001F525"])
    s, r = call("POST", "/api/react", {"key": it["key"], "emoji": "\U0001F525"}, Tb); check("social: reacting again removes it", s == 200 and not r["item"]["reactions"])
    s, r = call("POST", "/api/reply", {"key": it["key"], "text": "  proud of you  "}, Tb); check("social: friend replies", s == 200 and r["item"]["replies"][-1]["text"] == "proud of you")
    s, r = call("POST", "/api/react", {"key": it["key"], "emoji": "\U0001F525"}, Tc); check("social: outsider can't react to a friends-only post", s == 404)
    s, r = call("POST", "/api/checkin", {"habit_id": hc, "mood": 4, "note": "hello world", "audience": "public"}, Tc)
    s, f = call("GET", "/api/feed/public", tok=Ta); pub = next((i for i in f["items"] if i["user"]["name"] == "cat"), None)
    check("social: public post shows to everyone, without photos or replies", pub is not None and pub["photo"] is False and pub["replies"] == [])
    s, r = call("POST", "/api/reply", {"key": pub["key"], "text": "hi"}, Ta); check("social: strangers can't reply to public posts", s == 403)
    s, r = call("POST", "/api/react", {"key": pub["key"], "emoji": "\U0001F44F"}, Ta); check("social: anyone can react to a public post", s == 200)
    for t in (Ta, Tb, Hh): call("POST", "/api/post/report", {"key": pub["key"], "reason": "spam"}, t)
    s, f = call("GET", "/api/feed/public", tok=G); check("social: 3 reports hide a public post", not any(i["key"] == pub["key"] for i in f["items"]))
    s, f = call("GET", "/api/feed/public", tok=Tc); check("social: reported posts still show to their writer", any(i["key"] == pub["key"] for i in f["items"]))
    cid = call("GET", "/api/state", tok=Tc)[1]["user"]["id"]; s, r = call("POST", "/api/block", {"user": cid}, Tb); check("social: block a user", s == 200)
    s, r = call("POST", "/api/post/remove", {"key": it["key"]}, Tb); check("social: can't remove someone else's post", s == 404)
    s, r = call("POST", "/api/post/remove", {"key": it["key"]}, Ta); s, f = call("GET", "/api/feed/friends", tok=Tb)
    check("social: removing your post makes it private", not any(i["key"] == it["key"] for i in f["items"]))
    s, r = call("POST", "/api/skip", {"habit_id": hb2, "mood": 2, "sticker": "\U0001F912", "note": "sick"}, Tb); st = r["state"]
    check("social: skip is logged, private by default, not a show-up", s == 200 and st["habits"][0]["skipped_today"] and not st["habits"][0]["done_today"] and st["user"]["show_days"] == 0)
    s, d = call("GET", "/api/habit/%d" % hb2, tok=Tb); check("social: skip shows in the journal", d["entries"][0]["skip"] and d["entries"][0]["note"] == "sick" and d["stats"]["sessions"] == 0)
    s, r = call("POST", "/api/checkin", {"habit_id": hb2, "mood": 3}, Tb); st = r["state"]
    check("social: checking in after a skip replaces it", s == 200 and st["habits"][0]["done_today"] and not st["habits"][0]["skipped_today"])
    s, st = call("POST", "/api/pet", {"outfit": "scarf"}, Ta); check("social: outfit saved on the server for visiting pets", s == 200 and st["user"]["outfit"] == "scarf" and st["crew"]["members"][0]["outfit"] == "scarf")
    s, r = call("POST", "/api/pro/try", {}, Ta); check("pro: demo switch is off outside test mode", s == 404)
    s, st = call("POST", "/api/pro/interest", {}, Ta); check("pro: interest recorded", s == 200 and st["user"]["pro_interest"])
    # ---- push notifications (payload-free web push + a queue the service worker reads)
    st = call("GET", "/api/state", tok=Tb)[1]; check("push: server publishes its VAPID public key", len(st["vapid"]) == 87 and not st["user"]["push_on"] and st["user"]["notify"]["friends"])
    s, st = call("POST", "/api/push/subscribe", {"sub": {"endpoint": "http://127.0.0.1:8797/push/ben"}}, Tb); check("push: subscribe", s == 200 and st["user"]["push_on"])
    s, r = call("POST", "/api/push/subscribe", {"sub": {"endpoint": "x" * 700}}, Tb); check("push: junk subscription rejected", s == 400)
    hx = call("POST", "/api/habit", {"name": "Read 10 pages", "icon": "read"}, Ta)[1]["habits"][-1]["id"]
    s, r = call("POST", "/api/checkin", {"habit_id": hx, "mood": 4, "audience": "friends"}, Ta); time.sleep(.6)
    check("push: ana's second check-in today doesn't wake ben again", not PUSHED, PUSHED)
    s, st = call("POST", "/api/push/test", {}, Tb); time.sleep(.6)
    check("push: a push reaches the phone, signed with VAPID, no payload", len(PUSHED) == 1 and PUSHED[0]["path"] == "/push/ben" and PUSHED[0]["auth"].startswith("vapid t=") and ", k=" in PUSHED[0]["auth"] and PUSHED[0]["ttl"] == "86400", PUSHED)
    s, n = call("GET", "/api/notify/next", tok=Tb); check("push: the service worker fetches the message", n.get("title") == "Notifications are on!")
    s, n = call("GET", "/api/notify/next", tok=Tb); check("push: each message is delivered once", n == {})
    s, r = call("POST", "/api/reply", {"key": "c%d" % call("GET", "/api/habit/%d" % hb2, tok=Tb)[1]["entries"][0]["id"], "text": "thanks!"}, Ta); time.sleep(.6)
    s, n = call("GET", "/api/notify/next", tok=Tb); check("push: a reply notifies the post's owner", n.get("title") == "ana replied" and n.get("body") == "thanks!", n)
    call("POST", "/api/push/prefs", {"replies": False}, Tb); PUSHED.clear()
    call("POST", "/api/reply", {"key": "c%d" % call("GET", "/api/habit/%d" % hb2, tok=Tb)[1]["entries"][0]["id"], "text": "again"}, Ta); time.sleep(.6)
    check("push: turning a kind off stops it", not PUSHED and call("GET", "/api/notify/next", tok=Tb)[1] == {})
    Td, hd2 = mk("dee"); call("POST", "/api/crew/join", {"code": code}, Td); call("POST", "/api/push/subscribe", {"sub": {"endpoint": "http://127.0.0.1:8797/push/gone"}}, Ta)
    call("POST", "/api/checkin", {"habit_id": hd2, "mood": 5, "audience": "friends"}, Td); time.sleep(.8)
    s, n = call("GET", "/api/notify/next", tok=Tb); check("push: a friend's first check-in of the day notifies the group", n.get("title") == "dee showed up today", n)
    check("push: a phone that unsubscribed (410) is forgotten", not call("GET", "/api/state", tok=Ta)[1]["user"]["push_on"])
    # ---- weekly review
    uidb = call("GET", "/api/state", tok=Tb)[1]["user"]["id"]; lm = today - timedelta(days=today.weekday() + 7)
    for k in (0, 2): dbx.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins,mood,note) VALUES(?,?,?,?,?,?,?,?,?,?)", (uidb, hb2, (lm + timedelta(days=k)).isoformat(), 0, "wr%d" % k, "", "check", 0, 4 + k // 2, "great day" if k else "ok"))
    dbx.commit(); s, w = call("GET", "/api/review", tok=Tb); hw2 = w["habits"][0] if s == 200 else {}
    check("review: last week's days, goal, mood and best note", s == 200 and w["week_start"] == lm.isoformat() and hw2.get("done") == 2 and hw2.get("days")[:3] == [True, False, True] and hw2.get("mood") == 4.5 and hw2.get("note") == "great day", w)
    check("review: best day and group ranking", w["best_day"] == "Monday" and w["group"][0]["days"] >= 0 and any(g["me"] for g in w["group"]))
    lt = datetime.now(timezone.utc) + timedelta(hours=7)
    if lt.second > 50: time.sleep(61 - lt.second); lt = datetime.now(timezone.utc) + timedelta(hours=7)
    call("POST", "/api/push/prefs", {"replies": True}, Tb); call("GET", "/api/notify/next", tok=Tb)
    hwk = call("POST", "/api/habit", {"name": "Walk 8k steps", "icon": "walk"}, Tb)[1]["habits"][-1]["id"]
    call("POST", "/api/habit/edit", {"id": hwk, "remind": lt.strftime("%H:%M")}, Tb); time.sleep(2)
    s, n = call("GET", "/api/notify/next", tok=Tb); check("push: habit reminder fires at its time", n.get("title") == "Time for Walk 8k steps", n)
    time.sleep(1.2); check("push: a reminder fires only once a day", call("GET", "/api/notify/next", tok=Tb)[1] == {})
    s, st = call("POST", "/api/pet", {"map": "paris"}, Tb); check("map: pick the Paris village", s == 200 and st["user"]["map"] == "paris")
    s, r = call("POST", "/api/pet", {"map": "mars"}, Tb); check("map: unknown map rejected", s == 400)
    check("review: a concrete tip for a habit that slipped", w["tip"]["habit"] == hb2 and w["tip"]["action"] == "remind" and "slipped" in w["tip"]["text"], w["tip"])
    # ---- HABITat farm: tokens, double or nothing, stripes, bushes, plants, missed days
    def mk2(name, n=1, dw=7, first=True, **extra):
        t = call("POST", "/api/register", dict({"username": name, "password": "secret1", "simple": True}, **extra))[1]["token"]; hs = []
        if first: call("POST", "/api/hatch/first", {}, t)
        for k in range(n): hs = call("POST", "/api/habit", {"name": "H%d" % k, "icon": "water", "days_week": dw}, t)[1]["habits"]
        return t, [h["id"] for h in hs], dbx.execute("SELECT id FROM users WHERE username=?", (name,)).fetchone()[0]
    def redo(t, hid, uid):  # pretend the habit wasn't done yet today
        dbx.execute("DELETE FROM checkins WHERE habit_id=? AND day=?", (hid, today.isoformat())); dbx.commit()
        return call("POST", "/api/checkin", {"habit_id": hid, "mood": 4}, t)[1]
    s, r = call("POST", "/api/register", {"username": "farmx", "password": "secret1", "simple": True, "email": "nope"}); check("signup: a bad email is rejected", s == 400)
    s, r = call("POST", "/api/register", {"username": "farmx", "password": "secret1", "simple": True, "age_range": "99+"}); check("signup: unknown age range rejected", s == 400)
    Tf, hf2, uf2 = mk2("farmy", 2, email="farmy@example.com", age_range="18-24", gender="prefer_not", avatar="cat2")
    st = call("GET", "/api/state", tok=Tf)[1]; check("signup: profile saved with a face avatar", st["user"]["avatar"] == "cat2" and dbx.execute("SELECT email, age_range FROM users WHERE id=?", (uf2,)).fetchone() == ("farmy@example.com", "18-24"))
    s, r = call("POST", "/api/habit", {"name": "Third", "icon": "read"}, Tf); check("farm: two habits at most", s == 400)
    r = call("POST", "/api/checkin", {"habit_id": hf2[0], "mood": 4}, Tf)[1]; cid = r["farm"]["checkin_id"]
    s, c = call("POST", "/api/tokens/claim", {"checkin_id": cid}, Tf); check("tokens: keep the 10 tokens", s == 200 and c["amount"] == 10 and c["state"]["user"]["tokens"] == 10 and not c["state"]["user"]["unclaimed"])
    s, c = call("POST", "/api/tokens/claim", {"checkin_id": cid}, Tf); check("tokens: a check-in can only be collected once", s == 400)
    r = call("POST", "/api/checkin", {"habit_id": hf2[1], "mood": 4}, Tf)[1]; s, c = call("POST", "/api/tokens/claim", {"checkin_id": r["farm"]["checkin_id"], "gamble": True}, Tf)
    check("tokens: double or nothing pays 20 or 0", s == 200 and c["gamble"] and c["amount"] in (0, 20) and c["won"] == (c["amount"] == 20) and c["state"]["user"]["tokens"] == 10 + c["amount"], c)
    tok_now = c["state"]["user"]["tokens"]
    r = redo(Tf, hf2[0], uf2); check("eggs: the third stripe makes an egg ready in the bushes", r["farm"]["stripes"] == 3 and r["farm"]["egg_ready"] and r["state"]["user"]["eggs_ready"] == 1 and r["state"]["user"]["stripes"] == 0, r.get("farm"))
    call("POST", "/api/tokens/claim", {"checkin_id": r["farm"]["checkin_id"]}, Tf)
    s, b = call("POST", "/api/bush/pick", {"i": 2}, Tf)
    check("eggs: pick a bush, hatch what was inside, see the other four", s == 200 and len(b["bushes"]) == 5 and b["tier"] == b["bushes"][2] and b["state"]["village"]["pop"] == 2 and b["state"]["user"]["eggs_ready"] == 0, b)
    s, b = call("POST", "/api/bush/pick", {"i": 0}, Tf); check("eggs: no egg in the bushes without finishing habits", s == 400)
    st = call("GET", "/api/state", tok=Tf)[1]; s, r = call("POST", "/api/plant/buy", {"kind": "windmill"}, Tf); check("shop: tokens can't buy what you can't afford", s == 400 and "more tokens" in r["error"])
    dbx.execute("UPDATE users SET tokens=500 WHERE id=?", (uf2,)); dbx.commit()
    s, st = call("POST", "/api/plant/buy", {"kind": "lavender"}, Tf); pl = st["farm"]["plants"][0] if s == 200 else {}
    check("shop: buy a lavender patch, placed on a free plot", s == 200 and pl.get("kind") == "lavender" and st["user"]["tokens"] == 460 and st["farm"]["crops"] == "healthy", st if s != 200 else pl)
    call("POST", "/api/plant/buy", {"kind": "scarecrow"}, Tf); s, r = call("POST", "/api/plant/buy", {"kind": "scarecrow"}, Tf); check("shop: each plant has a limit", s == 400)
    s, st = call("POST", "/api/plant/buy", {"kind": "sunflower"}, Tf); r = redo(Tf, hf2[1], uf2)
    check("shop: sunflowers add a token to every finished habit", r["farm"]["reward"] == 11, r.get("farm"))
    check("shop: plants never touch eggs (no hatch from buying)", st["village"]["pop"] == 2)
    dbx.execute("UPDATE users SET income_day=? WHERE id=?", ((today - timedelta(days=3)).isoformat(), uf2)); dbx.commit()
    t0 = call("GET", "/api/state", tok=Tf)[1]["user"]
    check("shop: lavender earns 0.5 tokens a day while crops are alive", t0["farm_income"] == 1.5, t0["farm_income"])
    Tw, hw4, uw = mk2("farmw", 1)
    call("POST", "/api/checkin", {"habit_id": hw4[0], "mood": 3}, Tw); dbx.execute("UPDATE users SET tokens=100, stripes=2 WHERE id=?", (uw,)); dbx.commit()
    call("POST", "/api/plant/buy", {"kind": "lavender"}, Tw)
    dbx.execute("UPDATE checkins SET day=? WHERE user_id=?", ((today - timedelta(days=3)).isoformat(), uw)); dbx.commit()
    st = call("GET", "/api/state", tok=Tw)[1]["user"]; fv = call("GET", "/api/state", tok=Tw)[1]
    check("missed 2 days: the egg loses a stripe, crops wilt, the pet is sad", st["stripes"] == 1 and st["pet_mood"]["level"] == 2 and st["pet_mood"]["label"] == "Sad" and fv["farm"]["crops"] == "wilted", (st["stripes"], st["pet_mood"], fv["farm"]["crops"]))
    check("missed: the stripe is only lost once per absence", call("GET", "/api/state", tok=Tw)[1]["user"]["stripes"] == 1)
    dbx.execute("UPDATE checkins SET day=? WHERE user_id=?", ((today - timedelta(days=4)).isoformat(), uw)); dbx.commit()
    fv = call("GET", "/api/state", tok=Tw)[1]; check("missed 3 days: crops die and the pet cries", fv["farm"]["crops"] == "dead" and fv["user"]["pet_mood"]["label"] == "Crying", (fv["farm"]["crops"], fv["user"]["pet_mood"]))
    dbx.execute("UPDATE checkins SET day=? WHERE user_id=?", ((today - timedelta(days=7)).isoformat(), uw)); dbx.commit()
    check("missed 5+ days: deep sadness", call("GET", "/api/state", tok=Tw)[1]["user"]["pet_mood"] == {"level": 5, "label": "Deeply sad", "waiting": False})
    r = call("POST", "/api/checkin", {"habit_id": hw4[0], "mood": 4}, Tw)[1]
    check("coming back: crops alive and the pet happy right away", r["farm"]["welcome_back"] == 6 and r["state"]["farm"]["crops"] == "healthy" and r["state"]["user"]["pet_mood"]["level"] == 0, (r["farm"], r["state"]["farm"]["crops"]))
    Ti, hi2, ui = mk2("farmi", 1); call("POST", "/api/checkin", {"habit_id": hi2[0], "mood": 3}, Ti); dbx.execute("UPDATE users SET tokens=100 WHERE id=?", (ui,)); dbx.commit(); call("POST", "/api/plant/buy", {"kind": "lavender"}, Ti)
    dbx.execute("UPDATE checkins SET day=? WHERE user_id=?", ((today - timedelta(days=6)).isoformat(), ui)); dbx.execute("UPDATE users SET income_day=? WHERE id=?", ((today - timedelta(days=5)).isoformat(), ui)); dbx.commit()
    check("dead crops earn nothing (only the 2 days they were alive count)", call("GET", "/api/state", tok=Ti)[1]["user"]["farm_income"] == 1.0)
    Tg, hg4, ug = mk2("farmg", 1, dw=1)
    r = call("POST", "/api/checkin", {"habit_id": hg4[0], "mood": 5}, Tg)[1]; check("bonus: hitting the weekly goal gives +20 tokens", any(x["tokens"] == 20 for x in r["farm"]["bonus"]) and r["state"]["user"]["tokens"] == 20, r["farm"]["bonus"])
    T1, h1, u1 = mk2("grpa"); T2, h2, u2 = mk2("grpb")
    gc = call("POST", "/api/crew/create", {"name": "Pair"}, T1)[1]["crew"]["code"]; call("POST", "/api/crew/join", {"code": gc}, T2)
    r1 = call("POST", "/api/checkin", {"habit_id": h1[0], "mood": 4}, T1)[1]
    check("group bonus: waits until everyone shows up", not r1["farm"]["bonus"] and r1["state"]["crew"]["group_egg"] == {"done": 1, "total": 2, "hatched": False}, r1["state"]["crew"].get("group_egg"))
    r2 = call("POST", "/api/checkin", {"habit_id": h2[0], "mood": 4}, T2)[1]; s1 = call("GET", "/api/state", tok=T1)[1]
    check("group bonus: when the last friend checks in, everyone gets +5 tokens", any(x["tokens"] == 5 for x in r2["farm"]["bonus"]) and s1["user"]["tokens"] == 5 and r2["state"]["crew"]["group_egg"]["hatched"], r2["farm"]["bonus"])
    s, fv = call("GET", "/api/farm/%d" % u2, tok=T1); check("visit: see a friend's farm", s == 200 and fv["username"] == "grpb" and "plants" in fv["farm"] and fv["pet"])
    s, fv = call("GET", "/api/farm/%d" % u2, tok=Tf); check("visit: only friends in your group", s == 403)
    s, r = call("POST", "/api/crew/nudge", {"user": u2}, T1); check("cheer: send a friend a cheer", s == 200 and any("cheered you on" in e["text"] for e in call("GET", "/api/state", tok=T2)[1]["events"]))
    dbx.execute("UPDATE checkins SET day=? WHERE user_id=?", ((today - timedelta(days=4)).isoformat(), u2)); dbx.commit(); time.sleep(1.5)
    check("missed: after 3 missed days the group hears once", sum(1 for e in call("GET", "/api/state", tok=T1)[1]["events"] if "hasn't shown up in 3 days" in e["text"]) == 1)
finally:
    srv.terminate()
print("\n%d passed, %d failed" % (ok, fail)); sys.exit(1 if fail else 0)
