#!/usr/bin/env python3
"""ShowUp game server. Standard library only: python3 server.py

Env: PORT (8765), GAME_SPEED (12 = one real hour is 12 game hours; 1 = real time), TZ_OFFSET_HOURS (7),
     ANTHROPIC_API_KEY (turns on AI photo verification), VERIFY_MODEL, SHOWUP_DATA (data dir).
"""
import math, os, json, time, sqlite3, hashlib, secrets, base64, threading, re, random, statistics, mimetypes, urllib.request, urllib.error, urllib.parse
from datetime import datetime, timedelta, timezone, date
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("SHOWUP_DATA", os.path.join(ROOT, "data"))
PORT = int(os.environ.get("PORT", "8765"))
SPEED = float(os.environ.get("GAME_SPEED", "12"))
TEST_MODE = os.environ.get("TEST_MODE", "0") == "1"  # unlocks every building for trying things out
INCOME_BOOST = float(os.environ.get("INCOME_BOOST", "1"))
TZ = float(os.environ.get("TZ_OFFSET_HOURS", "7"))
API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")
MODEL = os.environ.get("VERIFY_MODEL", "claude-haiku-5-5")
os.makedirs(os.path.join(DATA, "proofs"), exist_ok=True)
LOCK = threading.RLock()
db = sqlite3.connect(os.path.join(DATA, "showup.db"), check_same_thread=False)
db.row_factory = sqlite3.Row
COLS, ROWS = 10, 12

KINDS = {
    # nature: spawn animals
    "meadow":   {"name": "Meadow",         "cat": "nature", "cost": 80,  "species": "rabbit",   "lvl": 1, "desc": "Spawns rabbits"},
    "pasture":  {"name": "Sheep Pasture",  "cat": "nature", "cost": 90,  "species": "sheep",    "lvl": 1, "desc": "Spawns sheep"},
    "grove":    {"name": "Bamboo Grove",   "cat": "nature", "cost": 120, "species": "panda",    "lvl": 1, "desc": "Spawns pandas"},
    "foxden":   {"name": "Fox Den",        "cat": "nature", "cost": 110, "species": "fox",      "lvl": 1, "desc": "Spawns foxes"},
    "swamp":    {"name": "Swamp",          "cat": "nature", "cost": 150, "species": "croc",     "lvl": 1, "desc": "Spawns crocodiles (strong)"},
    "pond":     {"name": "Lily Pond",      "cat": "nature", "cost": 100, "species": "frog",     "lvl": 2, "desc": "Spawns frogs"},
    "owltree":  {"name": "Owl Tree",       "cat": "nature", "cost": 150, "species": "owl",      "lvl": 2, "desc": "Spawns owls"},
    "jungle":   {"name": "Jungle",         "cat": "nature", "cost": 180, "species": "monkey",   "lvl": 2, "desc": "Spawns monkeys"},
    "cave":     {"name": "Mountain Cave",  "cat": "nature", "cost": 260, "species": "bear",     "lvl": 2, "desc": "Spawns bears"},
    "igloo":    {"name": "Ice Igloo",      "cat": "nature", "cost": 220, "species": "penguin",  "lvl": 3, "desc": "Spawns penguins"},
    "grassland":{"name": "Tall Grassland", "cat": "nature", "cost": 280, "species": "giraffe",  "lvl": 3, "desc": "Spawns giraffes"},
    "savanna":  {"name": "Savanna",        "cat": "nature", "cost": 400, "species": "elephant", "lvl": 4, "desc": "Spawns elephants (strong)"},
    "coop":     {"name": "Chicken Coop",   "cat": "nature", "cost": 70,  "species": "chicken",  "lvl": 1, "desc": "Spawns chickens"},
    "pigsty":   {"name": "Pig Pen",        "cat": "nature", "cost": 90,  "species": "pig",      "lvl": 1, "desc": "Spawns pigs"},
    "duckpond": {"name": "Duck Pond",      "cat": "nature", "cost": 100, "species": "duck",     "lvl": 2, "desc": "Spawns ducks"},
    "forest":   {"name": "Deer Forest",    "cat": "nature", "cost": 140, "species": "deer",     "lvl": 2, "desc": "Spawns deer"},
    "lagoon":   {"name": "Pink Lagoon",    "cat": "nature", "cost": 240, "species": "flamingo", "lvl": 3, "desc": "Spawns flamingos"},
    "tigerden": {"name": "Tiger Den",      "cat": "nature", "cost": 380, "species": "tiger",    "lvl": 4, "desc": "Spawns tigers (strong)"},
    "pride":    {"name": "Pride Rock",     "cat": "nature", "cost": 450, "species": "lion",     "lvl": 5, "desc": "Spawns lions (strongest)"},
    # homes: room for more animals
    "house":    {"name": "House",          "cat": "homes",  "cost": 60,  "cap": 4,  "lvl": 1, "desc": "Room for 4 more animals"},
    "farm":     {"name": "Farm",           "cat": "homes",  "cost": 70,  "cap": 2,  "lvl": 1, "desc": "Room for 2 more animals"},
    "treehouse":{"name": "Treehouse",      "cat": "homes",  "cost": 130, "cap": 5,  "lvl": 2, "desc": "Room for 5 more animals"},
    "burrows":  {"name": "Burrow Flats",   "cat": "homes",  "cost": 300, "cap": 10, "lvl": 4, "desc": "Room for 10 more animals"},
    # civic: your animals build these by themselves
    "hospital": {"name": "Hospital",       "cat": "civic",  "cost": 90,  "need": 60,  "power": 12, "lvl": 1, "desc": "+12 army power"},
    "police":   {"name": "Police Station", "cat": "civic",  "cost": 90,  "need": 60,  "power": 20, "lvl": 1, "desc": "+20 army power"},
    "school":   {"name": "School",         "cat": "civic",  "cost": 110, "need": 80,  "power": 8,  "lvl": 2, "desc": "+8 army power"},
    "library":  {"name": "Library",        "cat": "civic",  "cost": 120, "need": 90,  "bonus": 0.08, "lvl": 2, "desc": "+8% coins every time you show up"},
    "market":   {"name": "Market",         "cat": "civic",  "cost": 130, "need": 70,  "income": 4,  "lvl": 2, "desc": "Earns 4 coins an hour while you are away"},
    "barracks": {"name": "Barracks",       "cat": "civic",  "cost": 180, "need": 120, "power": 35, "lvl": 3, "desc": "+35 army power"},
    "watchtower":{"name": "Watchtower",    "cat": "civic",  "cost": 160, "need": 100, "power": 25, "lvl": 3, "desc": "+25 army power"},
    "palace":   {"name": "Palace",         "cat": "civic",  "cost": 300, "need": 240, "power": 40, "cap": 6, "lvl": 3, "desc": "+40 power, room for 6"},
    "bank":     {"name": "Bank",           "cat": "civic",  "cost": 350, "need": 200, "income": 10, "lvl": 4, "desc": "Earns 10 coins an hour while you are away"},
    "statue":   {"name": "Hero Statue",    "cat": "civic",  "cost": 500, "need": 300, "power": 70, "lvl": 5, "desc": "+70 army power. Pure glory"},
}
for _k in KINDS.values():
    if _k["cat"] == "nature": _k.setdefault("cap", 2)  # each animal spot also houses its first 2 animals
SPECIES = ["panda", "rabbit", "sheep", "fox", "frog", "owl", "monkey", "bear", "croc", "penguin", "giraffe", "elephant", "lion",
           "chicken", "pig", "duck", "deer", "flamingo", "tiger"]
SPECIES_POWER = {"panda": 3, "rabbit": 2, "sheep": 2, "fox": 3, "frog": 2, "owl": 3, "monkey": 3, "bear": 4, "croc": 5, "penguin": 4, "giraffe": 6, "elephant": 8, "lion": 9,
                 "chicken": 1, "pig": 2, "duck": 2, "deer": 3, "flamingo": 4, "tiger": 8}
RARITY = {"common": ["chicken", "rabbit", "sheep", "duck", "pig", "frog"],
          "rare": ["panda", "fox", "owl", "deer", "penguin", "monkey", "bear"],
          "epic": ["flamingo", "giraffe", "croc", "elephant"],
          "legendary": ["lion", "tiger"]}
RARITY_OF = {sp: r for r, l in RARITY.items() for sp in l}
# buddy care: treats come from showing up; petting, feeding and playing raise the bond level (which unlocks outfits)
BOND_AT = [0, 6, 15, 30, 50, 75, 105]           # bond needed for levels 1..7
CARE_MAX = {"pet": 5, "feed": 3, "play": 1}     # how many times a day each one still raises the bond
CARE_GAIN = {"pet": 1, "feed": 4, "play": 3}
TREATS_PER_SHOWUP = 2
def bond_info(bond):
    lv = sum(1 for b in BOND_AT if bond >= b); nxt = BOND_AT[lv] if lv < len(BOND_AT) else None
    return lv, bond - BOND_AT[lv - 1], (nxt - BOND_AT[lv - 1]) if nxt is not None else None
def care_today(u):
    try: c = json.loads(u["care"] or "{}")
    except ValueError: c = {}
    return c if c.get("day") == today() else {"day": today(), "pet": 0, "feed": 0, "play": 0}
# Egg economy (simple mode): check-ins warm an egg; the first egg hatches at once, then eggs cost 3, 4, 5 and then 6 check-ins.
# Hitting the weekly goal gives a golden egg (Rare or better). When the whole friend group shows up on the same day, everyone gets the group egg.
# Duplicates add a star; 3 stars make that species shiny. Bad-luck safety net: a Rare within every 5 eggs, an Epic within every 15.
EGG_COSTS = [1, 3, 4, 5, 6]
STARS_FOR_SHINY = 3
def egg_cost(hatched): return EGG_COSTS[min(hatched, len(EGG_COSTS) - 1)]
def add_animal(v, sp):
    """Put a hatched animal in the village; returns what happened (new species, a star, or turning shiny)."""
    v["animals"][sp] = v["animals"].get(sp, 0) + 1; res = {"sp": sp, "is_new": False, "stars": 0, "became_shiny": False}
    if sp not in v["seen"]: v["seen"].append(sp); res["is_new"] = True
    else:
        st = v["stars"].get(sp, 0) + 1; v["stars"][sp] = st; res["stars"] = st
        if st >= STARS_FOR_SHINY and sp not in v["shiny"]: v["shiny"].append(sp); res["became_shiny"] = True
    return res
def roll_tier(min_tier=None):
    r = random.random(); t = "common" if r < 0.62 else "rare" if r < 0.90 else "epic" if r < 0.98 else "legendary"
    order = ["common", "rare", "epic", "legendary"]
    if min_tier and order.index(t) < order.index(min_tier):
        r = random.random(); t = min_tier if r < 0.75 else order[min(3, order.index(min_tier) + 1)] if r < 0.95 else "legendary"
    return t
def pick_species(tier, seen):
    pool = RARITY[tier]; fresh = [x for x in pool if x not in seen]
    return random.choice(fresh if fresh and random.random() < 0.6 else pool)
def roll_animal(seen, first=False, boost=False):
    r = random.random() * (0.8 if boost else 1.0)  # verified check-ins (photo or timer) roll from a better range
    tier = ("rare" if r < 0.85 else "epic" if r < 0.98 else "legendary") if first else \
           ("common" if r < 0.62 else "rare" if r < 0.90 else "epic" if r < 0.98 else "legendary")
    pool = RARITY[tier]; fresh = [x for x in pool if x not in seen]
    sp = random.choice(fresh if fresh and random.random() < 0.6 else pool)  # leans toward animals you don't have yet
    return sp, tier
START_COINS, START_LAND, BASE_CAP, SPAWN_HOURS, WORK_PER_ANIMAL_HOUR = 150, 4, 6, 2.0, 2.0
SHIELD_COST, SHIELD_MAX, MILESTONES = 80, 2, [3, 7, 14, 30, 60, 100]
CREW_GOAL = 1000
# Simple mode (new players): features appear one at a time, counted in show-up days (days with at least one check-in).
UNLOCKS = [("crew", 0, "Crews", "Invite friends and keep each other going."),
           ("build", 2, "Building", "Spend coins on your first buildings."),
           ("chest", 3, "Daily chests", "A surprise chest every day you show up."),
           ("homes", 5, "More animals and homes", "Every animal type, homes, and your collection."),
           ("world", 14, "The World", "Battles for land, city buildings and more.")]
STARTER_KINDS = ["coop", "meadow", "grove"]
TIMER_MINUTES = (2, 10, 25, 50)  # 2 = the tiny version (half coins)
TIMER_SCALE = 60.0 if os.environ.get("TEST_MODE", "0") == "1" else 1.0  # test mode: one minute passes in one second
HABIT_ICONS = ("gym", "book", "walk", "other", "sleep", "lang", "phone", "read", "water", "veggies", "wake", "skill", "meditate", "journal", "tidy", "call")
AUDIENCES = ("me", "friends", "public")
REACTS = ("\U0001F4AA", "\U0001F525", "\U0001F44F", "\u2764\ufe0f", "\U0001F602")  # strong, fire, clap, heart, laugh
REPORT_HIDE_AT = 3

db.executescript("""
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, pw_hash TEXT, salt TEXT, token TEXT, created REAL,
  coins INTEGER, land INTEGER, village TEXT, last_tick REAL, crew_id INTEGER, is_bot INTEGER DEFAULT 0, bot_power INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS habits(id INTEGER PRIMARY KEY, user_id INTEGER, name TEXT, icon TEXT, created REAL);
CREATE TABLE IF NOT EXISTS checkins(id INTEGER PRIMARY KEY, user_id INTEGER, habit_id INTEGER, day TEXT, ts REAL, sha TEXT, reason TEXT, mode TEXT, coins INTEGER,
  UNIQUE(habit_id, day));
CREATE TABLE IF NOT EXISTS crews(id INTEGER PRIMARY KEY, name TEXT, code TEXT UNIQUE, vault INTEGER DEFAULT 0, goal INTEGER DEFAULT %d, created REAL);
CREATE TABLE IF NOT EXISTS crew_votes(crew_id INTEGER, user_id INTEGER, value INTEGER, PRIMARY KEY(crew_id, user_id));
CREATE TABLE IF NOT EXISTS push_subs(id INTEGER PRIMARY KEY, user_id INTEGER, endpoint TEXT UNIQUE, ts REAL);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, user_id INTEGER, kind TEXT, title TEXT, body TEXT, url TEXT, ts REAL, delivered INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS plants(id INTEGER PRIMARY KEY, user_id INTEGER, kind TEXT, x INTEGER, y INTEGER, ts REAL);
CREATE TABLE IF NOT EXISTS skips(id INTEGER PRIMARY KEY, user_id INTEGER, habit_id INTEGER, day TEXT, ts REAL, mood INTEGER DEFAULT 0, sticker TEXT DEFAULT '',
  note TEXT DEFAULT '', audience TEXT DEFAULT 'me', UNIQUE(habit_id, day));
CREATE TABLE IF NOT EXISTS reactions(post TEXT, user_id INTEGER, emoji TEXT, ts REAL, PRIMARY KEY(post, user_id, emoji));
CREATE TABLE IF NOT EXISTS replies(id INTEGER PRIMARY KEY, post TEXT, user_id INTEGER, text TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS reports(post TEXT, user_id INTEGER, reason TEXT, ts REAL, PRIMARY KEY(post, user_id));
CREATE TABLE IF NOT EXISTS hides(user_id INTEGER, post TEXT, PRIMARY KEY(user_id, post));
CREATE TABLE IF NOT EXISTS blocks(user_id INTEGER, blocked_id INTEGER, PRIMARY KEY(user_id, blocked_id));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, ts REAL, user_id INTEGER, crew_id INTEGER, kind TEXT, text TEXT, ref INTEGER);
CREATE TABLE IF NOT EXISTS attacks(id INTEGER PRIMARY KEY, ts REAL, day TEXT, attacker_id INTEGER, defender_id INTEGER, won INTEGER, loot INTEGER);
CREATE TABLE IF NOT EXISTS shield_days(user_id INTEGER, day TEXT, PRIMARY KEY(user_id, day));
CREATE TABLE IF NOT EXISTS timers(id INTEGER PRIMARY KEY, user_id INTEGER, habit_id INTEGER, started REAL, minutes INTEGER, used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS milestones(user_id INTEGER, n INTEGER, PRIMARY KEY(user_id, n));
""" % CREW_GOAL)
for _n, _d in [("journey", "INTEGER DEFAULT 0"), ("shields", "INTEGER DEFAULT 0"), ("chests", "INTEGER DEFAULT 0"), ("free_rush", "INTEGER DEFAULT 1"), ("bank", "REAL DEFAULT 0"),
               ("simple", "INTEGER DEFAULT 0"), ("save_week", "TEXT DEFAULT ''"), ("pet", "TEXT DEFAULT ''"), ("pet_name", "TEXT DEFAULT ''"), ("egg", "INTEGER DEFAULT 0"),
               ("treats", "INTEGER DEFAULT 0"), ("bond", "INTEGER DEFAULT 0"), ("care", "TEXT DEFAULT ''"),
               ("outfit", "TEXT DEFAULT ''"), ("notify", "TEXT DEFAULT ''"), ("map", "TEXT DEFAULT 'forest'"), ("warmth", "INTEGER DEFAULT 0"),
               ("tokens", "REAL DEFAULT 0"), ("stripes", "INTEGER DEFAULT 0"), ("bushes", "TEXT DEFAULT '[]'"), ("stripe_pen", "TEXT DEFAULT ''"), ("income_day", "TEXT DEFAULT ''"),
               ("scare_day", "TEXT DEFAULT ''"), ("email", "TEXT DEFAULT ''"), ("age_range", "TEXT DEFAULT ''"), ("gender", "TEXT DEFAULT ''"), ("avatar", "TEXT DEFAULT 'dog1'"), ("eggs_hatched", "INTEGER DEFAULT 0"),
               ("golden_week", "TEXT DEFAULT ''"), ("pity_r", "INTEGER DEFAULT 0"), ("pity_e", "INTEGER DEFAULT 0"), ("pro", "INTEGER DEFAULT 0"), ("pro_interest", "INTEGER DEFAULT 0"), ("audience", "TEXT DEFAULT 'friends'")]:
    if _n not in [r["name"] for r in db.execute("PRAGMA table_info(users)")]: db.execute("ALTER TABLE users ADD COLUMN %s %s" % (_n, _d))
for _n, _d in [("days_week", "INTEGER DEFAULT 7"), ("when_text", "TEXT DEFAULT ''"), ("tiny", "TEXT DEFAULT ''"), ("days_mask", "INTEGER DEFAULT 0"),
               ("remind", "TEXT DEFAULT ''"), ("paused", "INTEGER DEFAULT 0"), ("archived", "INTEGER DEFAULT 0")]:
    if _n not in [r["name"] for r in db.execute("PRAGMA table_info(habits)")]: db.execute("ALTER TABLE habits ADD COLUMN %s %s" % (_n, _d))
if "gday" not in [r["name"] for r in db.execute("PRAGMA table_info(crews)")]: db.execute("ALTER TABLE crews ADD COLUMN gday TEXT DEFAULT ''")
for _n, _d in [("tiny", "INTEGER DEFAULT 0"), ("mood", "INTEGER DEFAULT 0"), ("note", "TEXT DEFAULT ''"), ("late", "INTEGER DEFAULT 0"), ("minutes", "INTEGER DEFAULT 0"),
               ("sticker", "TEXT DEFAULT ''"), ("audience", "TEXT DEFAULT 'me'"), ("reward", "INTEGER DEFAULT 0"), ("claimed", "INTEGER DEFAULT 1"), ("gamble", "INTEGER DEFAULT 0")]:
    if _n not in [r["name"] for r in db.execute("PRAGMA table_info(checkins)")]: db.execute("ALTER TABLE checkins ADD COLUMN %s %s" % (_n, _d))
db.commit()

RATE = {}  # ip -> list of recent auth attempt times
def rate_limit(ip, limit=30, window=60.0):  # 30/min: a class on one Wi-Fi shares an IP
    t = now(); hits = [x for x in RATE.get(ip, []) if t - x < window]
    if len(hits) >= limit: raise ApiError(429, "Too many tries. Wait a minute and try again.")
    hits.append(t); RATE[ip] = hits
    if len(RATE) > 5000: RATE.clear()

class ApiError(Exception):
    def __init__(self, status, msg): self.status, self.msg = status, msg

# ----------------------------------------------------------------- time helpers
def now(): return time.time()
def local_dt(ts=None): return datetime.fromtimestamp(ts if ts is not None else now(), tz=timezone.utc) + timedelta(hours=TZ)
def today(): return local_dt().strftime("%Y-%m-%d")
def d2(s): return date.fromisoformat(s)

def streak_of(days, td):
    d = d2(td)
    if td not in days: d -= timedelta(days=1)
    n = 0
    while d.isoformat() in days: n += 1; d -= timedelta(days=1)
    return n

# ----------------------------------------------------------------- auth
def hash_pw(pw, salt): return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 200_000).hex()
def new_village():
    return {"buildings": [{"id": 1, "kind": "house", "x": 4, "y": 6}], "queue": [], "animals": {s: (2 if s == "panda" else 0) for s in SPECIES},
            "acc": {s: 0.0 for s in SPECIES}, "next_id": 2, "seen": ["panda"]}
def norm(v):
    for sp in SPECIES: v["animals"].setdefault(sp, 0); v["acc"].setdefault(sp, 0.0)
    v.setdefault("seen", [sp for sp in SPECIES if v["animals"][sp] > 0]); v.setdefault("stars", {}); v.setdefault("shiny", []); return v
def add_event(user_id, crew_id, kind, text, ref=None):
    db.execute("INSERT INTO events(ts,user_id,crew_id,kind,text,ref) VALUES(?,?,?,?,?,?)", (now(), user_id, crew_id, kind, text, ref))
def create_user(username, pw, bot=False, bot_power=0):
    salt = secrets.token_hex(16); token = secrets.token_hex(24)
    cur = db.execute("INSERT INTO users(username,pw_hash,salt,token,created,coins,land,village,last_tick,is_bot,bot_power) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                     (username, hash_pw(pw, salt), salt, token, now(), START_COINS, START_LAND, json.dumps(new_village()), now(), int(bot), bot_power))
    db.commit(); return cur.lastrowid, token
def seed_bots():
    for name, p, land in [("Sleepy Sloths", 25, 3), ("Owl Order", 90, 5), ("Tiger Tribe", 220, 7), ("Red Fox Clan", 400, 9)]:
        if not db.execute("SELECT 1 FROM users WHERE username=?", (name,)).fetchone():
            uid, _ = create_user(name, secrets.token_hex(12), True, p); db.execute("UPDATE users SET land=? WHERE id=?", (land, uid)); db.commit()
seed_bots()

def auth(handler):
    h = handler.headers.get("Authorization", "")
    tok = h[7:] if h.startswith("Bearer ") else ""
    if not tok: raise ApiError(401, "Please log in.")
    u = db.execute("SELECT * FROM users WHERE token=? AND is_bot=0", (tok,)).fetchone()
    if not u: raise ApiError(401, "Session expired. Please log in again.")
    return u

# ----------------------------------------------------------------- game logic
def cap_of(v): return BASE_CAP + sum(KINDS[b["kind"]].get("cap", 0) for b in v["buildings"])
def pop_of(v): return sum(v["animals"].values())
def user_days(uid, habit_id=None, shields=True):
    if habit_id: rows = db.execute("SELECT DISTINCT day FROM checkins WHERE habit_id=?", (habit_id,)).fetchall()
    else: rows = db.execute("SELECT DISTINCT day FROM checkins WHERE user_id=?", (uid,)).fetchall()
    out = {r["day"] for r in rows}
    if shields and not habit_id: out |= {r["day"] for r in db.execute("SELECT day FROM shield_days WHERE user_id=?", (uid,))}
    return out
def level_of(uid):
    lv = 1 + db.execute("SELECT COUNT(*) c FROM checkins WHERE user_id=?", (uid,)).fetchone()["c"] // 5
    return max(lv, 5) if TEST_MODE else lv
def show_days(uid): return len(user_days(uid, shields=False))
def unlocks_of(u):
    if not u["simple"]: return {k: True for k, *_ in UNLOCKS}, None
    n = show_days(u["id"]); un = {k: n >= at for k, at, *_ in UNLOCKS}
    nxt = next(({"key": k, "at": at, "left": at - n, "name": nm, "desc": ds} for k, at, nm, ds in UNLOCKS if n < at), None)
    return un, nxt
def kind_allowed(u, kind):
    un, _ = unlocks_of(u); k = KINDS[kind]
    if not un["build"]: return False
    if k["cat"] == "civic": return un["world"]
    if not un["homes"]: return kind in STARTER_KINDS
    return True
def week_key(td): y, w, _ = d2(td).isocalendar(); return "%d-W%02d" % (y, w)
def week_count(days, td):
    d = d2(td); mon = d - timedelta(days=d.weekday()); return sum(1 for i in range(7) if (mon + timedelta(days=i)).isoformat() in days)
def week_goal(uid):
    r = db.execute("SELECT MIN(days_week) m FROM habits WHERE user_id=? AND archived=0 AND paused=0", (uid,)).fetchone(); return int(r["m"]) if r and r["m"] else 4
SIMPLE_MAX_HABITS = 2   # HABITat: two habits, for everyone
PRO_MAX_HABITS = 2
LATE_EVERY_DAYS = 7  # "log yesterday" can be used once a week
def goal_of(h): return bin(h["days_mask"]).count("1") if h["days_mask"] else (h["days_week"] or 7)
def due_on(h, day, done_week):
    if h["days_mask"]: return bool(h["days_mask"] >> d2(day).weekday() & 1)
    return done_week < (h["days_week"] or 7)
def late_ok(uid, h, td):
    """Can this habit still be logged for yesterday? Honest, no proof, once a week per player."""
    if h["paused"] or h["archived"]: return False
    yd = (d2(td) - timedelta(days=1)).isoformat()
    if db.execute("SELECT 1 FROM checkins WHERE habit_id=? AND day=?", (h["id"], yd)).fetchone(): return False
    if h["created"] and h["created"] > day_start(td): return False
    since = (d2(td) - timedelta(days=LATE_EVERY_DAYS)).isoformat()
    return db.execute("SELECT 1 FROM checkins WHERE user_id=? AND late=1 AND ts>=?", (uid, day_start(since))).fetchone() is None
def day_start(day):
    return datetime.combine(d2(day), datetime.min.time()).replace(tzinfo=timezone.utc).timestamp() - TZ * 3600
def habit_detail(uid, hid):
    h = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (hid, uid)).fetchone()
    if not h: raise ApiError(404, "Habit not found.")
    td = today(); goal = goal_of(h)
    rows = db.execute("SELECT * FROM checkins WHERE habit_id=? ORDER BY day", (hid,)).fetchall(); days = {r["day"] for r in rows}
    # streaks in weeks (a weekly goal is the unit students actually plan in); this week counts once it's met
    start = local_dt(h["created"] or now()).date(); start -= timedelta(days=start.weekday())
    mon = d2(td) - timedelta(days=d2(td).weekday()); weeks = []
    w = start
    while w <= mon: weeks.append(week_count(days, w.isoformat()) >= goal); w += timedelta(days=7)
    cur = 0; i = len(weeks) - 1
    if weeks and not weeks[-1]: i -= 1
    while i >= 0 and weeks[i]: cur += 1; i -= 1
    best = run = 0
    for ok in weeks: run = run + 1 if ok else 0; best = max(best, run)
    first = d2(td).replace(day=1); elapsed = (d2(td) - first).days + 1
    if h["days_mask"]: due = sum(1 for k in range(elapsed) if h["days_mask"] >> (first + timedelta(days=k)).weekday() & 1)
    else: due = max(1, round((h["days_week"] or 7) * elapsed / 7))
    done_month = sum(1 for d in days if d >= first.isoformat())
    entries = [{"id": r["id"], "day": r["day"], "mode": r["mode"], "mood": r["mood"] or 0, "note": r["note"] or "", "late": bool(r["late"]), "minutes": r["minutes"] or 0,
                "tiny": bool(r["tiny"]), "sticker": r["sticker"] or "", "audience": r["audience"], "skip": False,
                "photo": os.path.isfile(os.path.join(DATA, "proofs", "%d.jpg" % r["id"]))} for r in rows]
    entries += [{"id": r["id"], "day": r["day"], "mode": "skip", "mood": r["mood"] or 0, "note": r["note"] or "", "late": False, "minutes": 0, "tiny": False,
                 "sticker": r["sticker"] or "", "audience": r["audience"], "skip": True, "photo": False} for r in db.execute("SELECT * FROM skips WHERE habit_id=?", (hid,))]
    entries.sort(key=lambda e: (e["day"], not e["skip"]), reverse=True)
    moods = [r["mood"] for r in rows if r["mood"]]
    return {"habit": {"id": h["id"], "name": h["name"], "icon": h["icon"], "days_week": h["days_week"] or 7, "days_mask": h["days_mask"] or 0, "remind": h["remind"] or "",
                      "tiny": h["tiny"] or "", "paused": bool(h["paused"]), "goal": goal, "created": h["created"]},
            "stats": {"week_streak": cur, "best_week_streak": best, "month_rate": min(100, round(done_month / max(1, due) * 100)), "month_done": done_month, "month_due": due,
                      "sessions": len(rows), "minutes": sum(r["minutes"] or 0 for r in rows), "avg_mood": round(sum(moods) / len(moods), 1) if moods else None},
            "entries": entries, "late_ok": late_ok(uid, h, td), "today": td}
def week_streak(days, td, goal):
    """Weeks in a row where the weekly goal was met. This week counts once it is met."""
    d = d2(td); mon = d - timedelta(days=d.weekday()); n = 0
    if week_count(days, td) >= goal: n = 1
    mon -= timedelta(days=7)
    while week_count(days, mon.isoformat()) >= goal: n += 1; mon -= timedelta(days=7)
    return n
def power_of(u, v, streak):
    if u["is_bot"]: return u["bot_power"] + 5 * u["land"]
    p = 10 * streak + 5 * u["land"] + sum(SPECIES_POWER[sp] * n for sp, n in v["animals"].items() if sp in SPECIES_POWER)
    for b in v["buildings"]: p += KINDS[b["kind"]].get("power", 0)
    return p
def income_of(v): return sum(KINDS[b["kind"]].get("income", 0) for b in v["buildings"])
def bonus_of(v): return min(0.24, sum(KINDS[b["kind"]].get("bonus", 0) for b in v["buildings"]))
def seconds_left_today():
    n = local_dt(); return int((n.replace(hour=23, minute=59, second=59, microsecond=0) - n).total_seconds()) + 1
def apply_shields(uid):
    """If yesterday was missed and the streak before it was worth saving, a shield covers the gap."""
    u = db.execute("SELECT shields FROM users WHERE id=?", (uid,)).fetchone(); td = today(); y = (d2(td) - timedelta(days=1)).isoformat()
    if not u or u["shields"] <= 0: return
    days = user_days(uid)
    if y in days: return
    if streak_of(days, y) < 2: return
    db.execute("INSERT OR IGNORE INTO shield_days(user_id,day) VALUES(?,?)", (uid, y)); db.execute("UPDATE users SET shields=shields-1 WHERE id=?", (uid,))
    add_event(uid, None, "shield", "A Streak Shield covered yesterday. Your streak lives!"); db.commit()
def crew_value(crew_id):
    if not crew_id: return 50, 0
    vals = [r["value"] for r in db.execute("SELECT value FROM crew_votes WHERE crew_id=?", (crew_id,))]
    return (int(round(statistics.median(vals))) if vals else 50), len(vals)

def tick(uid):
    u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone(); v = norm(json.loads(u["village"])); t = now()
    real = max(0.0, t - u["last_tick"]); dt = min(real / 3600.0 * SPEED, 24 * 30)
    if dt <= 0: return v
    inc = income_of(v); bank = min(inc * 12.0, (u["bank"] or 0.0) + inc * INCOME_BOOST * real / 3600.0) if inc else 0.0
    pop, cap = pop_of(v), cap_of(v)
    for sp in SPECIES:
        n = sum(1 for b in v["buildings"] if KINDS[b["kind"]].get("species") == sp)
        if not n: v["acc"][sp] = 0.0; continue
        v["acc"][sp] += dt / SPAWN_HOURS * n
        while v["acc"][sp] >= 1.0:
            v["acc"][sp] -= 1.0
            if pop < cap: v["animals"][sp] += 1; pop += 1
        if pop >= cap: v["acc"][sp] = min(v["acc"][sp], 1.0)
    work = dt * WORK_PER_ANIMAL_HOUR * pop
    while work > 0 and v["queue"]:
        q = v["queue"][0]; use = min(work, q["need"] - q["work"]); q["work"] += use; work -= use
        if q["work"] >= q["need"] - 1e-9:
            v["queue"].pop(0); v["buildings"].append({"id": v["next_id"], "kind": q["kind"], "x": q["x"], "y": q["y"]}); v["next_id"] += 1
            add_event(uid, u["crew_id"], "built", "Your animals finished a %s." % KINDS[q["kind"]]["name"])
    for sp in SPECIES:
        if v["animals"][sp] > 0 and sp not in v["seen"]: v["seen"].append(sp); add_event(uid, None, "species", "New species discovered: %s!" % sp)
    db.execute("UPDATE users SET village=?, last_tick=?, bank=? WHERE id=?", (json.dumps(v), t, bank, uid)); db.commit()
    return v

# ----------------------------------------------------------------- journey (the guided path for new players)
def jctx(uid, v, u):
    kinds = {b["kind"] for b in v["buildings"]}; days = user_days(uid, shields=False)
    return {"habits": db.execute("SELECT COUNT(*) c FROM habits WHERE user_id=?", (uid,)).fetchone()["c"], "checkins": db.execute("SELECT COUNT(*) c FROM checkins WHERE user_id=?", (uid,)).fetchone()["c"],
            "kinds": kinds, "crew": bool(u["crew_id"]), "streak": streak_of(user_days(uid), today()), "attacks": db.execute("SELECT COUNT(*) c FROM attacks WHERE attacker_id=?", (uid,)).fetchone()["c"],
            "pop": pop_of(v), "seen": len(v["seen"]), "days": len(days)}
JOURNEY = [
    ("habit",   "Pick a habit",            "Choose something a photo can prove: gym, study, a walk.",                "habits", 20,  0, lambda c: (c["habits"] >= 1, "%d/1" % min(1, c["habits"]))),
    ("showup",  "Show up",                 "Take a proof photo. You get coins and a new animal.",                    "habits", 50,  1, lambda c: (c["checkins"] >= 1, "%d/1" % min(1, c["checkins"]))),
    ("grove",   "Build a Bamboo Grove",    "Buildings spawn animals. Pandas will pop out of this one.",              "village", 40, 0, lambda c: ("grove" in c["kinds"], "")),
    ("civic",   "Build a Hospital, Police or School", "Your animals build these themselves. Watch them hammer.",    "village", 40, 0, lambda c: (bool(c["kinds"] & {"hospital", "police", "school"}), "")),
    ("crew",    "Join or start a crew",    "Friends set what showing up is worth and cheer you on.",                 "crew", 60,    0, lambda c: (c["crew"], "")),
    ("streak3", "Reach a 3-day streak",    "Show up 3 days in a row. Your streak is your army.",                    "habits", 100, 1, lambda c: (c["streak"] >= 3, "%d/3 days" % min(3, c["streak"]))),
    ("attack",  "Attack a rival",          "Pick the weakest clan and take their land.",                            "world", 50,   0, lambda c: (c["attacks"] >= 1, "")),
    ("pop10",   "Grow to 10 animals",      "More animals build faster and add army power.",                         "village", 80, 0, lambda c: (c["pop"] >= 10, "%d/10" % min(10, c["pop"]))),
    ("market",  "Build a Market",          "It earns coins while you are away. Collect them when you show up.",    "village", 60, 0, lambda c: ("market" in c["kinds"] or "bank" in c["kinds"], "")),
    ("species", "Discover 3 species",      "Build different nature spots to attract new animals.",                  "village", 100, 0, lambda c: (c["seen"] >= 3, "%d/3" % min(3, c["seen"]))),
    ("streak7", "Reach a 7-day streak",    "A full week of showing up.",                                            "habits", 200, 1, lambda c: (c["streak"] >= 7, "%d/7 days" % min(7, c["streak"]))),
    ("palace",  "Build a Palace",          "The heart of your empire.",                                             "village", 300, 1, lambda c: ("palace" in c["kinds"], "")),
]
def advance_journey(uid, v):
    while True:
        u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone(); i = u["journey"] or 0
        if i >= len(JOURNEY): return
        step = JOURNEY[i]
        if not step[6](jctx(uid, v, u))[0]: return
        db.execute("UPDATE users SET journey=journey+1, coins=coins+?, chests=chests+? WHERE id=?", (step[4], step[5], uid))
        add_event(uid, None, "journey", "Quest done: %s (+%d coins%s)" % (step[1], step[4], " and a chest" if step[5] else "")); db.commit()

def roll_chest():
    r = random.random()
    if r < 0.60: return "common", random.randint(10, 20), False
    if r < 0.88: return "rare", random.randint(30, 60), False
    if r < 0.98: return "epic", random.randint(80, 140), random.random() < 0.3
    return "legendary", 250, True

def verify_photo(img, habit_name):
    """Returns (ok, reason, mode). Real AI check only if ANTHROPIC_API_KEY is set."""
    if not (img[:3] == b"\xff\xd8\xff" or img[:8] == b"\x89PNG\r\n\x1a\n"): return False, "That file is not a photo.", "basic"
    if len(img) < 2000: return False, "That photo is too small to check.", "basic"
    if not API_KEY: return True, "Demo mode: no AI key set, so any new photo is accepted.", "demo"
    prompt = ("You verify proof photos for a habit app. The habit is: '%s'. Does this photo plausibly show the person doing, or having just done, "
              "this habit (a gym habit needs gym equipment or a workout setting; study needs a desk, books or a laptop in use; a walk needs an outdoor route)? "
              "Reject screenshots, photos of screens, stock or web images and unrelated scenes. Reply with only JSON: "
              '{"verdict":"accept" or "reject","reason":"max 12 words"}') % habit_name.replace("'", "")
    mt = "image/png" if img[:4] == b"\x89PNG" else "image/jpeg"
    body = {"model": MODEL, "max_tokens": 120, "messages": [{"role": "user", "content": [
        {"type": "image", "source": {"type": "base64", "media_type": mt, "data": base64.b64encode(img).decode()}}, {"type": "text", "text": prompt}]}]}
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=json.dumps(body).encode(),
                                 headers={"x-api-key": API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r: out = json.load(r)
        txt = "".join(c.get("text", "") for c in out.get("content", []))
        m = re.search(r"\{.*\}", txt, re.S); j = json.loads(m.group(0))
        return j.get("verdict") == "accept", str(j.get("reason", ""))[:120], "ai"
    except Exception as e:
        raise ApiError(503, "Photo verification is unavailable right now. Try again in a minute.")

def week_marks(days, td):
    d = d2(td); mon = d - timedelta(days=d.weekday()); out = []
    for i in range(7):
        x = mon + timedelta(days=i); out.append(-1 if x > d else (1 if x.isoformat() in days else 0))
    return out

def post_fields(body, u):
    try: md = int(body.get("mood", 0) or 0)
    except (TypeError, ValueError): md = 0
    md = md if 0 <= md <= 5 else 0
    stk = "".join(ch for ch in str(body.get("sticker", "") or "") if ord(ch) > 127)[:8]  # emoji only
    note = str(body.get("note", "") or "").strip()[:280]
    aud = body.get("audience") if body.get("audience") in AUDIENCES else ("friends" if u["simple"] else "me")
    return md, stk, note, aud
def get_post(key):
    if not key or key[0] not in "cs" or not key[1:].isdigit(): return None, None
    t = "checkins" if key[0] == "c" else "skips"
    return key[0], db.execute("SELECT * FROM %s WHERE id=?" % t, (int(key[1:]),)).fetchone()
def blocked_between(a, b):
    return db.execute("SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)", (a, b, b, a)).fetchone() is not None
def can_see(u, row):
    if row["user_id"] == u["id"]: return True
    if blocked_between(u["id"], row["user_id"]): return False
    if row["audience"] == "public": return True
    if row["audience"] == "friends":
        o = db.execute("SELECT crew_id FROM users WHERE id=?", (row["user_id"],)).fetchone()
        return bool(u["crew_id"] and o and o["crew_id"] == u["crew_id"])
    return False
def same_crew(u, uid2):
    o = db.execute("SELECT crew_id FROM users WHERE id=?", (uid2,)).fetchone()
    return uid2 == u["id"] or bool(u["crew_id"] and o and o["crew_id"] == u["crew_id"])
def post_item(u, kind, r, scope):
    key = kind + str(r["id"]); o = db.execute("SELECT id, username, pet, pet_name, outfit, avatar FROM users WHERE id=?", (r["user_id"],)).fetchone()
    h = db.execute("SELECT name, icon FROM habits WHERE id=?", (r["habit_id"],)).fetchone()
    rx = {}; mine = []
    for x in db.execute("SELECT user_id, emoji FROM reactions WHERE post=?", (key,)):
        rx[x["emoji"]] = rx.get(x["emoji"], 0) + 1
        if x["user_id"] == u["id"]: mine.append(x["emoji"])
    reps = [{"id": x["id"], "user": x["username"], "text": x["text"], "ts": x["ts"], "mine": x["user_id"] == u["id"]} for x in
            db.execute("SELECT r.id, r.text, r.ts, r.user_id, us.username FROM replies r JOIN users us ON us.id=r.user_id WHERE r.post=? ORDER BY r.id LIMIT 30", (key,))] if scope == "friends" else []
    photo = kind == "c" and scope == "friends" and os.path.isfile(os.path.join(DATA, "proofs", "%d.jpg" % r["id"]))
    return {"key": key, "id": r["id"], "kind": "skip" if kind == "s" else "done", "user": {"id": o["id"], "name": o["username"], "avatar": o["avatar"] or "dog1", "pet": o["pet"] or "", "pet_name": o["pet_name"] or "", "outfit": o["outfit"] or ""},
            "habit": {"name": h["name"] if h else "Habit", "icon": h["icon"] if h else "other"}, "mood": r["mood"] or 0, "sticker": r["sticker"] or "", "note": r["note"] or "",
            "verified": kind == "c" and r["mode"] in ("timer", "ai", "demo"), "minutes": (r["minutes"] or 0) if kind == "c" else 0, "late": bool(kind == "c" and r["late"]),
            "photo": photo, "day": r["day"], "ts": r["ts"], "audience": r["audience"], "mine": o["id"] == u["id"], "reactions": rx, "my_reactions": mine, "replies": reps}
def feed(u, scope):
    hidden = {x["post"] for x in db.execute("SELECT post FROM hides WHERE user_id=?", (u["id"],))}
    blocked = {x["b"] for x in db.execute("SELECT blocked_id b FROM blocks WHERE user_id=? UNION SELECT user_id b FROM blocks WHERE blocked_id=?", (u["id"], u["id"]))}
    since = now() - (7 if scope == "friends" else 3) * 86400; out = []
    if scope == "friends":
        ids = [x["id"] for x in db.execute("SELECT id FROM users WHERE crew_id=?", (u["crew_id"],))] if u["crew_id"] else [u["id"]]
        q = "SELECT * FROM %s WHERE user_id IN (" + ",".join("?" * len(ids)) + ") AND audience IN ('friends','public') AND ts>=? ORDER BY ts DESC LIMIT 60"
        args = (*ids, since)
    else:
        q = "SELECT * FROM %s WHERE audience='public' AND ts>=? ORDER BY ts DESC LIMIT 80"; args = (since,)
    for kind, t in (("c", "checkins"), ("s", "skips")):
        for r in db.execute(q % t, args):
            key = kind + str(r["id"])
            if key in hidden or r["user_id"] in blocked: continue
            if scope == "public" and r["user_id"] != u["id"] and db.execute("SELECT COUNT(*) n FROM reports WHERE post=?", (key,)).fetchone()["n"] >= REPORT_HIDE_AT: continue
            out.append((r["ts"], kind, r))
    out.sort(key=lambda x: -x[0])
    return [post_item(u, k, r, scope) for _, k, r in out[:50]]

# ----------------------------------------------------------------- web push (no packages: ES256 VAPID signing in pure Python)
# Pushes carry no payload, so nothing needs encrypting: the service worker wakes up and fetches /api/notify/next.
_P = 2**256 - 2**224 + 2**192 + 2**96 - 1
_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
_G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)
def _add(P1, P2):
    if P1 is None: return P2
    if P2 is None: return P1
    (x1, y1), (x2, y2) = P1, P2
    if x1 == x2 and (y1 + y2) % _P == 0: return None
    l = (3 * x1 * x1 - 3) * pow(2 * y1, -1, _P) if P1 == P2 else (y2 - y1) * pow(x2 - x1, -1, _P)
    l %= _P; x3 = (l * l - x1 - x2) % _P; return (x3, (l * (x1 - x3) - y1) % _P)
def _mul(k, P):
    R = None
    while k:
        if k & 1: R = _add(R, P)
        P = _add(P, P); k >>= 1
    return R
def b64u(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def es256_sign(d, msg):
    e = int.from_bytes(hashlib.sha256(msg).digest(), "big")
    while True:
        k = secrets.randbelow(_N - 1) + 1; r = _mul(k, _G)[0] % _N
        if not r: continue
        sg = pow(k, -1, _N) * (e + r * d) % _N
        if sg: return r.to_bytes(32, "big") + sg.to_bytes(32, "big")
def vapid_keys():
    fp = os.path.join(DATA, "vapid.json")
    if os.path.isfile(fp):
        j = json.load(open(fp)); return int(j["d"], 16), j["pub"]
    d = secrets.randbelow(_N - 1) + 1; X, Y = _mul(d, _G); pub = b64u(b"\x04" + X.to_bytes(32, "big") + Y.to_bytes(32, "big"))
    with open(fp, "w") as f: json.dump({"d": "%064x" % d, "pub": pub}, f)
    try: os.chmod(fp, 0o600)
    except OSError: pass
    return d, pub
VAPID_D, VAPID_PUB = vapid_keys()
VAPID_SUB = os.environ.get("VAPID_SUBJECT", "mailto:push@showup.example")
def vapid_header(endpoint):
    u = urllib.parse.urlsplit(endpoint); aud = "%s://%s" % (u.scheme, u.netloc)
    h = b64u(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode()); c = b64u(json.dumps({"aud": aud, "exp": int(now()) + 12 * 3600, "sub": VAPID_SUB}, separators=(",", ":")).encode())
    sig = b64u(es256_sign(VAPID_D, (h + "." + c).encode()))
    return "vapid t=%s.%s.%s, k=%s" % (h, c, sig, VAPID_PUB)
def _send_push(endpoint):
    try:
        req = urllib.request.Request(endpoint, data=b"", method="POST", headers={"TTL": "86400", "Urgency": "normal", "Authorization": vapid_header(endpoint), "Content-Length": "0"})
        with urllib.request.urlopen(req, timeout=15) as r: return r.status
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):  # the phone unsubscribed: forget it
            with LOCK: db.execute("DELETE FROM push_subs WHERE endpoint=?", (endpoint,)); db.commit()
        return e.code
    except Exception: return 0
NOTIFY_KINDS = ("friends", "replies", "reminders", "review")
def notify_prefs(u):
    try: p = json.loads(u["notify"] or "{}")
    except ValueError: p = {}
    return {k: bool(p.get(k, True)) for k in NOTIFY_KINDS}
def notify(uid, kind, title, body, url="/"):
    """Queue a notification and wake the user's phones. Only if they turned notifications on and want this kind."""
    u = db.execute("SELECT notify FROM users WHERE id=?", (uid,)).fetchone()
    subs = [r["endpoint"] for r in db.execute("SELECT endpoint FROM push_subs WHERE user_id=?", (uid,))]
    if not u or not subs or not notify_prefs(u)[kind]: return False
    db.execute("INSERT INTO notifications(user_id,kind,title,body,url,ts,delivered) VALUES(?,?,?,?,?,?,0)", (uid, kind, title[:80], body[:200], url, now()))
    db.execute("DELETE FROM notifications WHERE user_id=? AND ts<?", (uid, now() - 3 * 86400))
    for ep in subs: threading.Thread(target=_send_push, args=(ep,), daemon=True).start()
    return True
_sent = set()
def reminder_loop():
    """Every 30 seconds: habit reminders at their time, and the weekly review on Monday at 9:00."""
    while True:
        try:
            with LOCK:
                t = local_dt(); hm = t.strftime("%H:%M"); td = today()
                for h in db.execute("SELECT h.* FROM habits h JOIN push_subs p ON p.user_id=h.user_id WHERE h.remind=? AND h.archived=0 AND h.paused=0 GROUP BY h.id", (hm,)).fetchall():
                    key = ("r", h["id"], td)
                    if key in _sent: continue
                    _sent.add(key); hd = user_days(h["user_id"], h["id"])
                    if td in hd or not due_on(h, td, week_count(hd, td)): continue
                    notify(h["user_id"], "reminders", "Time for %s" % h["name"], "Check in when you're done. Your buddy is waiting!", "/")
                if t.weekday() == 0 and hm == "09:00":
                    for r in db.execute("SELECT DISTINCT user_id FROM push_subs").fetchall():
                        key = ("w", r["user_id"], td)
                        if key in _sent: continue
                        _sent.add(key); notify(r["user_id"], "review", "Your weekly review is ready", "See how last week went and what to try this week.", "/?review=1")
                for m in db.execute("SELECT id, username, crew_id FROM users WHERE simple=1 AND crew_id IS NOT NULL").fetchall():
                    key = ("away", m["id"], td)
                    if key in _sent or missed_days(m["id"], td) != 3: continue
                    _sent.add(key)
                    for f in db.execute("SELECT id FROM users WHERE crew_id=? AND id!=?", (m["crew_id"], m["id"])).fetchall():
                        add_event(f["id"], m["crew_id"], "away", "%s hasn't shown up in 3 days. Send a cheer?" % m["username"])
                        notify(f["id"], "friends", "%s misses the group" % m["username"], "%s hasn't shown up in 3 days. Send a cheer?" % m["username"], "/")
                db.commit()
                if len(_sent) > 20000: _sent.clear()
        except Exception as e: print("reminder loop:", e)
        time.sleep(float(os.environ.get("REMINDER_EVERY", "30")))


def weekly_review(u, which="last"):
    uid = u["id"]; td = d2(today()); mon = td - timedelta(days=td.weekday()) - (timedelta(days=7) if which == "last" else timedelta(0)); days = [(mon + timedelta(days=i)).isoformat() for i in range(7)]
    habits = []; tot = goal = 0; moods = []; per_day = [0] * 7
    for h in db.execute("SELECT * FROM habits WHERE user_id=? AND archived=0 ORDER BY id", (uid,)):
        rows = {r["day"]: r for r in db.execute("SELECT day, mood, note FROM checkins WHERE habit_id=? AND day>=? AND day<=?", (h["id"], days[0], days[-1]))}
        g = 0 if h["paused"] else goal_of(h); n = len(rows); tot += min(n, g) if g else 0; goal += g
        for i, d in enumerate(days):
            if d in rows: per_day[i] += 1
        hm = [r["mood"] for r in rows.values() if r["mood"]]; moods += hm
        notes = [r["note"] for r in rows.values() if r["note"]]
        hist = [week_count(user_days(uid, h["id"]), (mon - timedelta(days=7 * k)).isoformat()) for k in (1, 2)]
        habits.append({"id": h["id"], "name": h["name"], "icon": h["icon"], "done": n, "goal": g, "hit": bool(g) and n >= g, "paused": bool(h["paused"]),
                       "days": [d in rows for d in days], "mood": round(sum(hm) / len(hm), 1) if hm else None, "note": max(notes, key=len) if notes else "",
                       "remind": h["remind"] or "", "prev": hist, "goal_n": h["days_week"] or 7, "mask": h["days_mask"] or 0})
    best = max(range(7), key=lambda i: per_day[i]) if any(per_day) else None
    group = []
    if u["crew_id"]:
        for m in db.execute("SELECT id, username, pet, outfit FROM users WHERE crew_id=?", (u["crew_id"],)):
            n = db.execute("SELECT COUNT(DISTINCT day) c FROM checkins WHERE user_id=? AND day>=? AND day<=?", (m["id"], days[0], days[-1])).fetchone()["c"]
            group.append({"name": m["username"], "pet": m["pet"] or "", "outfit": m["outfit"] or "", "days": n, "me": m["id"] == uid})
        group.sort(key=lambda x: -x["days"])
    # one concrete suggestion for the coming week
    tip = None; act = [x for x in habits if not x["paused"] and x["goal"]]
    for x in act:
        if x["hit"] and all(p >= x["goal"] for p in x["prev"]) and not x["mask"] and x["goal_n"] < 7:
            tip = {"text": "You hit %s three weeks in a row. Ready to try %d days a week?" % (x["name"], x["goal_n"] + 1), "habit": x["id"], "action": "goal", "value": x["goal_n"] + 1}; break
    if not tip:
        for x in sorted(act, key=lambda x: x["done"] / max(1, x["goal"])):
            if x["done"] * 2 < x["goal"]:
                if not x["remind"]: tip = {"text": "%s slipped last week (%d of %d). A daily reminder at a set time helps a lot." % (x["name"], x["done"], x["goal"]), "habit": x["id"], "action": "remind"}
                elif not x["mask"] and x["goal_n"] > 2: tip = {"text": "%s slipped last week (%d of %d). Try a smaller goal: %d days a week is still progress." % (x["name"], x["done"], x["goal"], x["goal_n"] - 1), "habit": x["id"], "action": "goal", "value": x["goal_n"] - 1}
                else: tip = {"text": "%s was hard last week. On busy days, the tiny version still counts." % x["name"], "habit": x["id"], "action": None}
                break
    if not tip: tip = {"text": "Solid week. Keep the same plan, and invite a friend to show up with you." if not u["crew_id"] else "Solid week. Keep the same plan and cheer on your group.", "habit": None, "action": None}
    return {"week_start": days[0], "week_end": days[-1], "habits": habits, "done": tot, "goal": goal, "avg_mood": round(sum(moods) / len(moods), 1) if moods else None,
            "best_day": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][best] if best is not None else None, "per_day": per_day,
            "group": group, "tip": tip, "any": any(per_day)}


# ================================================================= HABITat farm economy (simple mode)
# Doing a habit: +10 tokens (or double-or-nothing: 20 or 0) and +1 stripe on your egg. 3 stripes: pick one of 5 bushes, each hiding an egg.
# Tokens buy plants. Plants never touch eggs: the only way to hatch an animal is to do your habits.
TOKENS_PER_HABIT, LATE_TOKENS, WEEKLY_BONUS, GROUP_BONUS = 10, 5, 20, 5
STRIPES_PER_EGG, BUSHES = 3, 5
STRIPE_LOSS_AFTER, WILT_AFTER, DIE_AFTER = 2, 2, 3   # missed days
PLANTS = {
    "lavender":   {"name": "Lavender patch", "price": 40,  "max": 4, "income": 0.5, "desc": "+0.5 tokens every day"},
    "apple":      {"name": "Apple tree",     "price": 60,  "max": 3, "treats": 1,   "desc": "+1 treat a day for your pet"},
    "sunflower":  {"name": "Sunflowers",     "price": 80,  "max": 2, "value": 1,    "desc": "+1 token each time you finish a habit"},
    "scarecrow":  {"name": "Scarecrow",      "price": 100, "max": 1, "value": 5,    "desc": "Lose a double-or-nothing? Get 5 tokens back (once a day)"},
    "sprinkler":  {"name": "Sprinkler",      "price": 120, "max": 1,                "desc": "Crops last 1 extra day before wilting or dying"},
    "beehive":    {"name": "Beehive",        "price": 150, "max": 1, "value": 15,   "desc": "+15 tokens when you hit your weekly goal"},
    "pumpkin":    {"name": "Pumpkin patch",  "price": 200, "max": 1, "value": 15,   "desc": "+15 tokens when you come back after missed days"},
    "greenhouse": {"name": "Greenhouse",     "price": 300, "max": 1,                "desc": "Your crops never die (they can still wilt)"},
    "windmill":   {"name": "Windmill",       "price": 500, "max": 1, "income": 5,   "desc": "+5 tokens every day"},
}
AGE_RANGES = ("13-17", "18-24", "25-34", "35-44", "45+")
GENDERS = ("woman", "man", "nonbinary", "other", "prefer_not")
AVATARS = ("dog1", "dog2", "dog3", "cat1", "cat2", "cat3")
GRID = 8
RESERVED = {(0, 0), (1, 0), (0, 1), (1, 1), (3, 0), (4, 0), (3, 1), (4, 1), (4, 2), (4, 3), (4, 4), (4, 5), (4, 6), (4, 7), (7, 0), (0, 6)}
HOUSE_RING = {(2, 0), (2, 1), (5, 0), (5, 1), (2, 2), (3, 2), (5, 2)}  # keep the barn clear
PLOTS = sorted([(x, y) for x in range(GRID) for y in range(GRID) if (x, y) not in RESERVED | HOUSE_RING],
               key=lambda t: (min(abs(t[0] - 6) + abs(t[1] - 4), abs(t[0] - 2) + abs(t[1] - 4)), -t[0], t[1]))
MOOD_LABELS = ["Happy", "A little sad", "Sad", "Crying", "Lonely", "Deeply sad"]
def plant_rows(uid): return db.execute("SELECT * FROM plants WHERE user_id=? ORDER BY id", (uid,)).fetchall()
def plant_counts(uid):
    c = {}
    for r in plant_rows(uid): c[r["kind"]] = c.get(r["kind"], 0) + 1
    return c
def crop_limits(counts):
    extra = 1 if counts.get("sprinkler") else 0
    return WILT_AFTER + extra, (None if counts.get("greenhouse") else DIE_AFTER + extra)
def missed_on(real, day):
    """Missed days as of `day`: 0 if the player showed up that day."""
    if day in real: return 0
    past = [d for d in real if d < day]
    return (d2(day) - d2(max(past))).days - 1 if past else 0
def crop_state(uid, counts=None):
    counts = counts if counts is not None else plant_counts(uid); wilt, die = crop_limits(counts); m = missed_days(uid, today())
    return "dead" if die is not None and m >= die else "wilted" if m >= wilt else "healthy"
def pet_mood(uid):
    td = today(); real = user_days(uid, shields=False)
    if td in real: return {"level": 0, "label": "Happy", "waiting": False}
    m = missed_days(uid, td) if real else 0
    return {"level": min(m, 5), "label": MOOD_LABELS[min(m, 5)] if m else "Waiting for you", "waiting": m == 0}
def apply_absence(uid):
    """2nd missed day: the egg loses one stripe (once per absence, never below zero)."""
    u = db.execute("SELECT stripes, stripe_pen FROM users WHERE id=?", (uid,)).fetchone(); real = user_days(uid, shields=False); td = today()
    if not real or td in real: return
    last = max(real)
    if (d2(td) - d2(last)).days - 1 >= STRIPE_LOSS_AFTER and (u["stripe_pen"] or "") != last and (u["stripes"] or 0) > 0:
        db.execute("UPDATE users SET stripes=stripes-1, stripe_pen=? WHERE id=?", (last, uid)); db.commit()
def accrue_farm(uid):
    """Daily plant income and apple treats, for every day the crops were alive. Returns tokens added."""
    u = db.execute("SELECT income_day FROM users WHERE id=?", (uid,)).fetchone(); td = today(); counts = plant_counts(uid)
    if not counts: db.execute("UPDATE users SET income_day=? WHERE id=?", (td, uid)); return 0
    start = d2(u["income_day"]) + timedelta(days=1) if u["income_day"] else d2(td)
    inc = sum(PLANTS[k].get("income", 0) * n for k, n in counts.items()); treats = sum(PLANTS[k].get("treats", 0) * n for k, n in counts.items())
    real = user_days(uid, shields=False); wilt, die = crop_limits(counts); got = tr = 0; d = start
    while d <= d2(td):
        if die is None or missed_on(real, d.isoformat()) < die: got += inc; tr += treats
        d += timedelta(days=1)
    if d2(td) >= start: db.execute("UPDATE users SET tokens=tokens+?, treats=treats+?, income_day=? WHERE id=?", (got, tr, td, uid)); db.commit()
    return got
def make_bushes(uid):
    u = db.execute("SELECT pity_r, pity_e, bushes FROM users WHERE id=?", (uid,)).fetchone()
    floor = "epic" if (u["pity_e"] or 0) >= 14 else "rare" if (u["pity_r"] or 0) >= 4 else None
    sets = json.loads(u["bushes"] or "[]"); sets.append([roll_tier(floor) for _ in range(BUSHES)])
    db.execute("UPDATE users SET bushes=? WHERE id=?", (json.dumps(sets), uid))
def add_stripe(uid):
    """One finished habit = one stripe. Returns (stripes shown now, egg ready?)."""
    u = db.execute("SELECT stripes FROM users WHERE id=?", (uid,)).fetchone(); st = (u["stripes"] or 0) + 1; ready = False
    if st >= STRIPES_PER_EGG: make_bushes(uid); ready = True; shown = STRIPES_PER_EGG; st -= STRIPES_PER_EGG
    else: shown = st
    db.execute("UPDATE users SET stripes=? WHERE id=?", (st, uid)); return shown, ready
def farm_view(uid, td):
    counts = plant_counts(uid); cs = crop_state(uid, counts)
    return {"plants": [{"id": r["id"], "kind": r["kind"], "x": r["x"], "y": r["y"]} for r in plant_rows(uid)], "crops": cs, "counts": counts}

SPNAME_PY = {"sheep": "Sheep", "fox": "Fox", "owl": "Owl", "monkey": "Monkey", "giraffe": "Giraffe", "lion": "Lion", "panda": "Panda", "rabbit": "Rabbit", "frog": "Frog", "bear": "Bear",
             "croc": "Croc", "penguin": "Penguin", "elephant": "Elephant", "chicken": "Chicken", "pig": "Pig", "duck": "Duck", "deer": "Deer", "flamingo": "Flamingo", "tiger": "Tiger"}
def missed_days(uid, td):
    real = user_days(uid, shields=False)
    if td in real: return 0
    last = max(real) if real else None
    return (d2(td) - d2(last)).days - 1 if last else 0
def crew_summary(u):
    if not u["crew_id"]: return None
    c = db.execute("SELECT * FROM crews WHERE id=?", (u["crew_id"],)).fetchone()
    if not c: return None
    td = today(); members = []
    for m in db.execute("SELECT id,username,pet,pet_name,outfit,avatar FROM users WHERE crew_id=? ORDER BY id", (c["id"],)):
        days = user_days(m["id"]); done = db.execute("SELECT 1 FROM checkins WHERE user_id=? AND day=?", (m["id"], td)).fetchone() is not None
        row = db.execute("SELECT value FROM crew_votes WHERE crew_id=? AND user_id=?", (c["id"], m["id"])).fetchone()
        members.append({"id": m["id"], "username": m["username"], "done_today": done, "streak": streak_of(days, td), "vote": row["value"] if row else None, "pet": m["pet"] or "", "pet_name": m["pet_name"] or "", "outfit": m["outfit"] or "", "away": missed_days(m["id"], td), "avatar": m["avatar"] or "dog1"})
    val, nv = crew_value(c["id"])
    group_egg = {"done": sum(1 for m in members if m["done_today"]), "total": len(members), "hatched": (c["gday"] or "") == td}
    feed = []
    for e in db.execute("SELECT * FROM events WHERE crew_id=? ORDER BY id DESC LIMIT 25", (c["id"],)):
        feed.append({"id": e["id"], "ts": e["ts"], "kind": e["kind"], "text": e["text"], "ref": e["ref"]})
    return {"id": c["id"], "name": c["name"], "code": c["code"], "vault": c["vault"], "goal": c["goal"], "members": members, "value": val, "votes": nv, "feed": feed, "group_egg": group_egg}

def build_state(uid):
    u0 = db.execute("SELECT simple, save_week, shields FROM users WHERE id=?", (uid,)).fetchone(); wk = week_key(today())
    if u0["simple"] and u0["save_week"] != wk:  # one free streak save every week, no buying needed
        db.execute("UPDATE users SET save_week=?, shields=MAX(shields,1) WHERE id=?", (wk, uid)); db.commit()
    apply_shields(uid); v = tick(uid)
    if not u0["simple"]: advance_journey(uid, v)
    farm_added = 0
    if u0["simple"]: apply_absence(uid); farm_added = accrue_farm(uid)
    u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone(); td = today()
    days = user_days(uid); st = streak_of(days, td); lvl = level_of(uid)
    habits = []
    for h in db.execute("SELECT * FROM habits WHERE user_id=? AND archived=0 ORDER BY id", (uid,)):
        hd = user_days(uid, h["id"]); ci = db.execute("SELECT id, mood FROM checkins WHERE habit_id=? AND day=?", (h["id"], td)).fetchone(); wd = week_count(hd, td)
        sk = db.execute("SELECT id, mood FROM skips WHERE habit_id=? AND day=?", (h["id"], td)).fetchone()
        habits.append({"id": h["id"], "name": h["name"], "icon": h["icon"], "streak": streak_of(hd, td), "done_today": ci is not None, "week": week_marks(hd, td),
                       "days_week": goal_of(h), "week_done": wd, "when": h["when_text"] or "", "tiny": h["tiny"] or "",
                       "days_mask": h["days_mask"] or 0, "remind": h["remind"] or "", "paused": bool(h["paused"]),
                       "due_today": not h["paused"] and (ci is not None or due_on(h, td, wd)), "mood_today": ci["mood"] if ci else 0, "checkin_today": ci["id"] if ci else None,
                       "late_ok": late_ok(uid, h, td), "skipped_today": sk is not None and ci is None})
    heat = []
    for i in range(34, -1, -1):
        dd = (d2(td) - timedelta(days=i)).isoformat()
        heat.append(db.execute("SELECT COUNT(*) c FROM checkins WHERE user_id=? AND day=?", (uid, dd)).fetchone()["c"])
    evs = [{"id": e["id"], "ts": e["ts"], "kind": e["kind"], "text": e["text"]} for e in db.execute("SELECT * FROM events WHERE user_id=? ORDER BY id DESC LIMIT 15", (uid,))]
    val, _ = crew_value(u["crew_id"])
    ctx = jctx(uid, v, u); ji = u["journey"] or 0
    steps = []
    for i, p in enumerate(JOURNEY):
        done, prog = p[6](ctx) if i >= ji else (True, "")
        steps.append({"id": p[0], "title": p[1], "desc": p[2], "tab": p[3], "reward": p[4], "chest": bool(p[5]), "done": i < ji, "prog": prog if i == ji else ""})
    inc = income_of(v); attacked = db.execute("SELECT 1 FROM attacks WHERE attacker_id=? AND day=?", (uid, td)).fetchone() is not None
    next_mile = next((m for m in MILESTONES if m > st), None)
    tm = db.execute("SELECT * FROM timers WHERE user_id=? AND used=0 ORDER BY id DESC LIMIT 1", (uid,)).fetchone()
    timer = {"id": tm["id"], "habit_id": tm["habit_id"], "minutes": tm["minutes"], "left": max(0, int(tm["minutes"] * 60 / TIMER_SCALE - (now() - tm["started"]))),
             "total": int(tm["minutes"] * 60 / TIMER_SCALE)} if tm else None
    un, nxt = unlocks_of(u); real_days = user_days(uid, shields=False); goal = week_goal(uid)
    last = max(real_days) if real_days else None; since = (d2(td) - d2(last)).days if last else None
    return {"user": {"id": uid, "username": u["username"], "coins": u["coins"], "land": u["land"], "level": lvl, "streak": st,
                     "checked_today": td in days and db.execute("SELECT 1 FROM checkins WHERE user_id=? AND day=?", (uid, td)).fetchone() is not None,
                     "power": power_of(u, v, st), "reward_base": val, "total_checkins": ctx["checkins"], "shields": u["shields"], "chests": u["chests"],
                     "bank": int(u["bank"] or 0), "bank_cap": inc * 12, "income": inc, "bonus": bonus_of(v), "attacked_today": attacked,
                     "ends_in": seconds_left_today(), "next_milestone": next_mile, "land_cost": 80 * (u["land"] - 2), "shield_cost": SHIELD_COST, "free_rush": bool(u["free_rush"]),
                     "simple": bool(u["simple"]), "show_days": len(real_days), "days_since": since, "week_goal": goal, "week_done": week_count(real_days, td),
                     "week_streak": week_streak(days, td, goal), "unlocks": un, "next_unlock": nxt, "test_mode": TEST_MODE,
                     "pet": u["pet"] or "", "pet_name": u["pet_name"] or "", "egg": u["egg"] or 0, "outfit": u["outfit"] or "", "pro": bool(u["pro"]),
                     "audience": u["audience"] or "friends", "pro_interest": bool(u["pro_interest"]), "notify": notify_prefs(u), "map": u["map"] or "forest",
                     "egg_state": {"warmth": u["warmth"] or 0, "cost": egg_cost(u["eggs_hatched"] or 0), "hatched": u["eggs_hatched"] or 0, "cold": missed_days(uid, td) >= 2},
                     "golden_this_week": (u["golden_week"] or "") == week_key(td), "away": missed_days(uid, td),
                     "tokens": round(u["tokens"] or 0, 1), "stripes": u["stripes"] or 0, "stripes_per_egg": STRIPES_PER_EGG, "eggs_ready": len(json.loads(u["bushes"] or "[]")),
                     "avatar": u["avatar"] or "dog1", "pet_mood": pet_mood(uid), "farm_income": farm_added, "stripe_lost": bool(last) and td not in real_days and (db.execute("SELECT stripe_pen FROM users WHERE id=?", (uid,)).fetchone()["stripe_pen"] or "") == last,
                     "unclaimed": [{"checkin_id": c["id"], "reward": c["reward"]} for c in db.execute("SELECT id, reward FROM checkins WHERE user_id=? AND claimed=0 AND reward>0 ORDER BY id DESC LIMIT 4", (uid,))],
                     "push_on": db.execute("SELECT 1 FROM push_subs WHERE user_id=?", (uid,)).fetchone() is not None,
                     "treats": u["treats"] or 0, "bond": u["bond"] or 0, "bond_level": bond_info(u["bond"] or 0)[0], "bond_into": bond_info(u["bond"] or 0)[1],
                     "bond_need": bond_info(u["bond"] or 0)[2], "care": {k: care_today(u)[k] for k in CARE_MAX}, "care_max": CARE_MAX},
            "habits": habits, "max_habits": (PRO_MAX_HABITS if u["pro"] else SIMPLE_MAX_HABITS) if u["simple"] else (3 if lvl >= 10 else 2),
            "journey": {"index": ji, "total": len(JOURNEY), "steps": steps, "done": ji >= len(JOURNEY)},
            "village": {"buildings": v["buildings"], "queue": v["queue"], "animals": v["animals"], "seen": v["seen"], "stars": v.get("stars", {}), "shiny": v.get("shiny", []), "cap": cap_of(v), "pop": pop_of(v),
                        "slots_used": len(v["buildings"]) + len(v["queue"]), "slots_max": 8 + 2 * u["land"], "cols": COLS, "rows": ROWS},
            "species": SPECIES, "rarity": RARITY_OF, "vapid": VAPID_PUB, "plants_catalog": PLANTS, "farm": farm_view(uid, td) if u["simple"] else None, "kinds": KINDS, "starter_kinds": STARTER_KINDS, "timer": timer, "timer_minutes": TIMER_MINUTES, "events": evs, "heatmap": heat, "crew": crew_summary(u), "mode": "ai" if API_KEY else "demo", "day": td, "speed": SPEED}

def free_tile(v):
    used = {(b["x"], b["y"]) for b in v["buildings"] + v["queue"]}
    cand = [(x, y) for x in range(COLS) for y in range(ROWS) if (x, y) not in used and not (x < 3 and y < 2)]
    if not cand: return None
    cand.sort(key=lambda p: (p[0] - 4.5) ** 2 + (p[1] - 6) ** 2 + random.random() * 6)
    return cand[0]

def win_chance(a, d):
    r = random.Random(1); wins = sum(1 for _ in range(600) if a * r.uniform(0.85, 1.15) > d * r.uniform(0.85, 1.15)); return wins / 600.0
def defense_of(row, td):
    v = tick(row["id"]) if not row["is_bot"] else json.loads(row["village"]); days = user_days(row["id"]); st = streak_of(days, td)
    done = row["is_bot"] or (td in days); p = power_of(row, v, st)
    return p, int(p * (1.15 if done else 0.8)), bool(done), st

# ----------------------------------------------------------------- API
def client_ip(h):
    fwd = h.headers.get("X-Forwarded-For", "")  # set by the hosting platform's proxy
    return fwd.split(",")[0].strip() if fwd else h.client_address[0]

def api(method, path, h, body):
    with LOCK:
        if path in ("/api/register", "/api/login") and method == "POST": rate_limit(client_ip(h))
        if path == "/api/register" and method == "POST":
            name = str(body.get("username", "")).strip(); pw = str(body.get("password", ""))
            name = re.sub(r"\s+", " ", name)
            if not 1 <= len(name) <= 20 or any(ord(ch) < 32 or ord(ch) == 127 for ch in name): raise ApiError(400, "Pick a name from 1 to 20 characters.")
            if len(pw) < 6: raise ApiError(400, "Password needs at least 6 characters.")
            if db.execute("SELECT 1 FROM users WHERE lower(username)=lower(?)", (name,)).fetchone(): raise ApiError(409, "That name is taken.")
            email = str(body.get("email", "") or "").strip()[:120]; age = body.get("age_range") or ""; gen = body.get("gender") or ""; av = body.get("avatar") or "dog1"
            if email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email): raise ApiError(400, "That email doesn't look right.")
            if age and age not in AGE_RANGES: raise ApiError(400, "Pick an age range.")
            if gen and gen not in GENDERS: raise ApiError(400, "Pick an option for gender.")
            if av not in AVATARS: av = "dog1"
            uid, tok = create_user(name, pw)
            db.execute("UPDATE users SET email=?, age_range=?, gender=?, avatar=? WHERE id=?", (email, age, gen, av, uid))
            if body.get("simple"):
                v = new_village(); v["animals"]["panda"] = 0; v["seen"] = []
                db.execute("UPDATE users SET simple=1, village=? WHERE id=?", (json.dumps(v), uid)); db.commit()
            return {"token": tok}
        if path == "/api/login" and method == "POST":
            u = db.execute("SELECT * FROM users WHERE lower(username)=lower(?) AND is_bot=0", (str(body.get("username", "")),)).fetchone()
            if not u or not secrets.compare_digest(hash_pw(str(body.get("password", "")), u["salt"]), u["pw_hash"]): raise ApiError(401, "Wrong username or password.")
            tok = secrets.token_hex(24); db.execute("UPDATE users SET token=? WHERE id=?", (tok, u["id"])); db.commit(); return {"token": tok}
        if path.startswith("/api/invite/") and method == "GET":
            c = db.execute("SELECT * FROM crews WHERE code=?", (path.rsplit("/", 1)[1].strip().upper()[:12],)).fetchone()
            if not c: raise ApiError(404, "That invite link doesn't work anymore.")
            ms = [r["username"] for r in db.execute("SELECT username FROM users WHERE crew_id=? ORDER BY id", (c["id"],))]
            return {"crew": c["name"], "by": ms[0] if ms else "", "members": len(ms), "full": len(ms) >= 5}
        u = auth(h); uid = u["id"]
        if path == "/api/state": return build_state(uid)
        if path == "/api/pet/act" and method == "POST":
            act = body.get("act")
            if act not in CARE_MAX: raise ApiError(400, "Pet, feed or play.")
            if not u["pet"]: raise ApiError(400, "Hatch your egg first.")
            c = care_today(u); gain = CARE_GAIN[act] if c[act] < CARE_MAX[act] else 0
            if act == "feed":
                if c["feed"] >= CARE_MAX["feed"]: raise ApiError(400, "Too full! Try again tomorrow.")
                if u["treats"] < 1: raise ApiError(400, "No treats left. Show up to earn more.")
                db.execute("UPDATE users SET treats=treats-1 WHERE id=?", (uid,))
            c[act] += 1
            db.execute("UPDATE users SET bond=bond+?, care=? WHERE id=?", (gain, json.dumps(c), uid)); db.commit()
            return {"gain": gain, "state": build_state(uid)}
        if path == "/api/pet" and method == "POST":
            if "egg" in body: db.execute("UPDATE users SET egg=? WHERE id=?", (min(2, max(0, int(body.get("egg") or 0))), uid))
            if "map" in body:
                if body.get("map") not in ("forest", "town", "paris", "beach", "snow"): raise ApiError(400, "Unknown map.")
                db.execute("UPDATE users SET map=? WHERE id=?", (body["map"], uid))
            if "outfit" in body:
                of = str(body.get("outfit") or "")
                if of not in ("", "none", "bow", "scarf", "flowers", "shades", "party", "crown"): raise ApiError(400, "Unknown outfit.")
                db.execute("UPDATE users SET outfit=? WHERE id=?", (of, uid))
            if "name" in body:
                nm = re.sub(r"\s+", " ", str(body.get("name", ""))).strip()[:16]
                if not nm or any(ord(ch) < 32 for ch in nm): raise ApiError(400, "Give your buddy a name.")
                db.execute("UPDATE users SET pet_name=? WHERE id=?", (nm, uid))
            db.commit(); return build_state(uid)
        if path == "/api/dev/day" and method == "POST":
            if not TEST_MODE: raise ApiError(404, "Not found.")
            hb = db.execute("SELECT id FROM habits WHERE user_id=? ORDER BY id LIMIT 1", (uid,)).fetchone()
            if not hb: raise ApiError(400, "Add a habit first.")
            days = user_days(uid, shields=False); d = d2(min(days)) if days else d2(today())
            d -= timedelta(days=1)  # add a past show-up day, the same as having shown up one more day
            db.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins) VALUES(?,?,?,?,?,?,?,?)", (uid, hb["id"], d.isoformat(), now(), secrets.token_hex(16), "test day", "test", 0))
            db.commit(); return build_state(uid)
        if path == "/api/habit" and method == "POST":
            st = build_state(uid); name = str(body.get("name", "")).strip()[:30]; icon = body.get("icon") if body.get("icon") in HABIT_ICONS else "other"
            try: dw = min(7, max(1, int(body.get("days_week", 7))))
            except (TypeError, ValueError): dw = 7
            when, tiny = str(body.get("when", "")).strip()[:30], str(body.get("tiny", "")).strip()[:60]
            if not name: raise ApiError(400, "Give the habit a name.")
            if len(st["habits"]) >= st["max_habits"]: raise ApiError(400, "You can have up to %d habits. Finish strong on these first." % st["max_habits"] if u["simple"] else "Habit slots are full. A third slot unlocks at level 10.")
            db.execute("INSERT INTO habits(user_id,name,icon,created,days_week,when_text,tiny) VALUES(?,?,?,?,?,?,?)", (uid, name, icon, now(), dw, when, tiny)); db.commit(); return build_state(uid)
        m = re.fullmatch(r"/api/habit/(\d+)", path)
        if m and method == "GET": return habit_detail(uid, int(m.group(1)))
        if path == "/api/habit/edit" and method == "POST":
            h = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (int(body.get("id", 0) or 0), uid)).fetchone()
            if not h: raise ApiError(404, "Habit not found.")
            f = {}
            if "name" in body:
                nm = str(body["name"]).strip()[:30]
                if not nm: raise ApiError(400, "Give the habit a name.")
                f["name"] = nm
            if "icon" in body: f["icon"] = body["icon"] if body["icon"] in HABIT_ICONS else "other"
            if "tiny" in body: f["tiny"] = str(body["tiny"]).strip()[:60]
            if "days_mask" in body:
                mk = int(body["days_mask"] or 0) & 127; f["days_mask"] = mk
                if mk: f["days_week"] = bin(mk).count("1")
            if "days_week" in body and not f.get("days_mask"):
                try: f["days_week"] = min(7, max(1, int(body["days_week"])))
                except (TypeError, ValueError): raise ApiError(400, "Pick 1 to 7 days a week.")
            if "remind" in body:
                rm = str(body["remind"] or "").strip()
                if rm and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", rm): raise ApiError(400, "Pick a reminder time like 20:00.")
                f["remind"] = rm
            if "paused" in body: f["paused"] = 1 if body["paused"] else 0
            if f: db.execute("UPDATE habits SET %s WHERE id=?" % ", ".join(k + "=?" for k in f), (*f.values(), h["id"])); db.commit()
            return build_state(uid)
        if path == "/api/habit/delete" and method == "POST":
            h = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (int(body.get("id", 0) or 0), uid)).fetchone()
            if not h: raise ApiError(404, "Habit not found.")
            db.execute("UPDATE habits SET archived=1 WHERE id=?", (h["id"],)); db.execute("UPDATE timers SET used=2 WHERE habit_id=? AND used=0", (h["id"],)); db.commit()
            return build_state(uid)  # history stays, so past show-up days and unlocks don't disappear
        if path == "/api/hatch/first" and method == "POST":
            if not u["simple"]: raise ApiError(400, "Not available.")
            if u["pet"]: raise ApiError(409, "You already hatched your first egg.")
            v = tick(uid); sp = pick_species("common", []); res = add_animal(v, sp)
            db.execute("UPDATE users SET pet=?, village=?, eggs_hatched=eggs_hatched+1 WHERE id=?", (sp, json.dumps(v), uid)); db.commit()
            return {"sp": sp, "tier": "common", "hatch": res, "state": build_state(uid)}
        if path == "/api/tokens/claim" and method == "POST":
            c = db.execute("SELECT * FROM checkins WHERE id=? AND user_id=?", (int(body.get("checkin_id", 0) or 0), uid)).fetchone()
            if not c or c["claimed"] or not c["reward"]: raise ApiError(400, "Nothing to collect for that check-in.")
            gamble = bool(body.get("gamble")); won = None; refund = 0; amount = c["reward"]
            if gamble:
                won = random.random() < 0.5; amount = c["reward"] * 2 if won else 0
                if not won and plant_counts(uid).get("scarecrow") and (u["scare_day"] or "") != today():
                    refund = PLANTS["scarecrow"]["value"]; db.execute("UPDATE users SET scare_day=? WHERE id=?", (today(), uid))
            db.execute("UPDATE checkins SET claimed=1, gamble=? WHERE id=?", (1 if gamble else 0, c["id"]))
            db.execute("UPDATE users SET tokens=tokens+? WHERE id=?", (amount + refund, uid)); db.commit()
            return {"gamble": gamble, "won": won, "amount": amount, "refund": refund, "state": build_state(uid)}
        if path == "/api/bush/pick" and method == "POST":
            row = db.execute("SELECT bushes, pity_r, pity_e FROM users WHERE id=?", (uid,)).fetchone(); sets = json.loads(row["bushes"] or "[]")
            if not sets: raise ApiError(400, "No egg is waiting in the bushes yet. Finish your habits to fill your egg.")
            i = int(body.get("i", -1) if body.get("i") is not None else -1)
            if not 0 <= i < len(sets[0]): raise ApiError(400, "Pick one of the bushes.")
            tiers = sets.pop(0); tier = tiers[i]; v = tick(uid); sp = pick_species(tier, v["seen"]); res = add_animal(v, sp)
            pr = 0 if tier != "common" else (row["pity_r"] or 0) + 1; pe = 0 if tier in ("epic", "legendary") else (row["pity_e"] or 0) + 1
            db.execute("UPDATE users SET bushes=?, village=?, pity_r=?, pity_e=?, eggs_hatched=eggs_hatched+1 WHERE id=?", (json.dumps(sets), json.dumps(v), pr, pe, uid))
            add_event(uid, u["crew_id"], "hatch", "%s found a %s egg in the bushes: %s!" % (u["username"], tier, SPNAME_PY.get(sp, sp))); db.commit()
            return {"sp": sp, "tier": tier, "bushes": tiers, "picked": i, "hatch": res, "state": build_state(uid)}
        if path == "/api/plant/buy" and method == "POST":
            k = body.get("kind")
            if k not in PLANTS: raise ApiError(400, "Unknown plant.")
            P = PLANTS[k]; counts = plant_counts(uid); tok = db.execute("SELECT tokens FROM users WHERE id=?", (uid,)).fetchone()["tokens"] or 0
            if counts.get(k, 0) >= P["max"]: raise ApiError(400, "You already have the most %s you can place." % P["name"].lower())
            if tok < P["price"]: raise ApiError(400, "You need %d more tokens. Finish a habit to earn more." % int(math.ceil(P["price"] - tok)))
            used = {(r["x"], r["y"]) for r in plant_rows(uid)}; spot = next((t for t in PLOTS if t not in used), None)
            if not spot: raise ApiError(400, "Your farm is full.")
            accrue_farm(uid)
            db.execute("INSERT INTO plants(user_id,kind,x,y,ts) VALUES(?,?,?,?,?)", (uid, k, spot[0], spot[1], now()))
            db.execute("UPDATE users SET tokens=tokens-? WHERE id=?", (P["price"], uid)); db.commit(); return build_state(uid)
        m = re.fullmatch(r"/api/farm/(\d+)", path)
        if m and method == "GET":
            t = db.execute("SELECT * FROM users WHERE id=?", (int(m.group(1)),)).fetchone()
            if not t or not (t["id"] == uid or (u["crew_id"] and t["crew_id"] == u["crew_id"])): raise ApiError(403, "You can only visit farms of friends in your group.")
            vt = norm(json.loads(t["village"])); td = today()
            return {"id": t["id"], "username": t["username"], "avatar": t["avatar"] or "dog1", "pet": t["pet"] or "", "pet_name": t["pet_name"] or "", "outfit": t["outfit"] or "",
                    "animals": vt["animals"], "shiny": vt.get("shiny", []), "mood": pet_mood(t["id"]), "farm": farm_view(t["id"], td),
                    "done_today": db.execute("SELECT 1 FROM checkins WHERE user_id=? AND day=?", (t["id"], td)).fetchone() is not None}
        if path == "/api/profile" and method == "POST":
            if body.get("avatar") is not None:
                if body["avatar"] not in AVATARS: raise ApiError(400, "Pick one of the faces.")
                db.execute("UPDATE users SET avatar=? WHERE id=?", (body["avatar"], uid))
            db.commit(); return build_state(uid)
        if path == "/api/skip" and method == "POST":
            h = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (int(body.get("habit_id", 0) or 0), uid)).fetchone()
            if not h: raise ApiError(404, "Habit not found.")
            td = today()
            if db.execute("SELECT 1 FROM checkins WHERE habit_id=? AND day=?", (h["id"], td)).fetchone(): raise ApiError(409, "You already did this one today.")
            md, stk, note, aud = post_fields(body, u); aud = body.get("audience") if body.get("audience") in AUDIENCES else "me"
            db.execute("INSERT OR REPLACE INTO skips(user_id,habit_id,day,ts,mood,sticker,note,audience) VALUES(?,?,?,?,?,?,?,?)", (uid, h["id"], td, now(), md, stk, note, aud)); db.commit()
            return {"ok": True, "state": build_state(uid)}
        if path in ("/api/feed/friends", "/api/feed/public") and method == "GET":
            return {"items": feed(u, path.rsplit("/", 1)[1]), "reacts": REACTS}
        if path == "/api/react" and method == "POST":
            kind, r = get_post(str(body.get("key", "")))
            if not r or not can_see(u, r): raise ApiError(404, "Post not found.")
            e = body.get("emoji")
            if e not in REACTS: raise ApiError(400, "Pick one of the reactions.")
            if db.execute("SELECT 1 FROM reactions WHERE post=? AND user_id=? AND emoji=?", (body["key"], uid, e)).fetchone():
                db.execute("DELETE FROM reactions WHERE post=? AND user_id=? AND emoji=?", (body["key"], uid, e))
            else: db.execute("INSERT INTO reactions(post,user_id,emoji,ts) VALUES(?,?,?,?)", (body["key"], uid, e, now()))
            db.commit(); return {"item": post_item(u, kind, r, "friends" if same_crew(u, r["user_id"]) else "public")}
        if path == "/api/reply" and method == "POST":
            kind, r = get_post(str(body.get("key", "")))
            if not r or not can_see(u, r): raise ApiError(404, "Post not found.")
            if not same_crew(u, r["user_id"]): raise ApiError(403, "Only friends in your group can reply.")
            text = re.sub(r"\s+", " ", str(body.get("text", ""))).strip()[:140]
            if not text: raise ApiError(400, "Write something first.")
            db.execute("INSERT INTO replies(post,user_id,text,ts) VALUES(?,?,?,?)", (body["key"], uid, text, now()))
            if r["user_id"] != uid: add_event(r["user_id"], None, "nudge", "%s replied to your check-in: %s" % (u["username"], text[:60])); notify(r["user_id"], "replies", "%s replied" % u["username"], text[:120], "/")
            db.commit(); return {"item": post_item(u, kind, r, "friends")}
        if path == "/api/post/remove" and method == "POST":
            kind, r = get_post(str(body.get("key", "")))
            if not r or r["user_id"] != uid: raise ApiError(404, "Post not found.")
            db.execute("UPDATE %s SET audience='me' WHERE id=?" % ("checkins" if kind == "c" else "skips"), (r["id"],)); db.commit(); return {"ok": True}
        if path == "/api/post/hide" and method == "POST":
            db.execute("INSERT OR IGNORE INTO hides(user_id,post) VALUES(?,?)", (uid, str(body.get("key", ""))[:20])); db.commit(); return {"ok": True}
        if path == "/api/post/report" and method == "POST":
            kind, r = get_post(str(body.get("key", "")))
            if not r or not can_see(u, r): raise ApiError(404, "Post not found.")
            db.execute("INSERT OR IGNORE INTO reports(post,user_id,reason,ts) VALUES(?,?,?,?)", (body["key"], uid, str(body.get("reason", ""))[:60], now()))
            db.execute("INSERT OR IGNORE INTO hides(user_id,post) VALUES(?,?)", (uid, body["key"])); db.commit(); return {"ok": True}
        if path == "/api/block" and method == "POST":
            other = int(body.get("user", 0) or 0)
            if other == uid or not db.execute("SELECT 1 FROM users WHERE id=?", (other,)).fetchone(): raise ApiError(400, "Can't block that user.")
            db.execute("INSERT OR IGNORE INTO blocks(user_id,blocked_id) VALUES(?,?)", (uid, other)); db.commit(); return {"ok": True}
        if path == "/api/review" and method == "GET": return weekly_review(u, "last")
        if path == "/api/review/this" and method == "GET": return weekly_review(u, "this")
        if path == "/api/push/subscribe" and method == "POST":
            ep = str((body.get("sub") or {}).get("endpoint", ""))
            if not ep.startswith("https://") and not (TEST_MODE or os.environ.get("PUSH_ALLOW_HTTP")) or len(ep) > 600: raise ApiError(400, "That push subscription doesn't look right.")
            db.execute("INSERT OR REPLACE INTO push_subs(user_id,endpoint,ts) VALUES(?,?,?)", (uid, ep, now())); db.commit(); return build_state(uid)
        if path == "/api/push/unsubscribe" and method == "POST":
            db.execute("DELETE FROM push_subs WHERE user_id=?" + (" AND endpoint=?" if body.get("endpoint") else ""), (uid, body["endpoint"]) if body.get("endpoint") else (uid,)); db.commit(); return build_state(uid)
        if path == "/api/push/prefs" and method == "POST":
            pr = notify_prefs(u); pr.update({k: bool(body[k]) for k in NOTIFY_KINDS if k in body})
            db.execute("UPDATE users SET notify=? WHERE id=?", (json.dumps(pr), uid)); db.commit(); return build_state(uid)
        if path == "/api/push/test" and method == "POST":
            if not notify(uid, "friends", "Notifications are on!", "You'll hear when friends check in, reply, and at your reminder times.", "/"): raise ApiError(400, "Turn notifications on first.")
            db.commit(); return {"ok": True}
        if path == "/api/notify/next" and method == "GET":
            r = db.execute("SELECT * FROM notifications WHERE user_id=? AND delivered=0 ORDER BY id LIMIT 1", (uid,)).fetchone()
            if not r: return {}
            db.execute("UPDATE notifications SET delivered=1 WHERE id=?", (r["id"],)); db.commit(); return {"title": r["title"], "body": r["body"], "url": r["url"]}
        if path == "/api/pro/interest" and method == "POST":
            db.execute("UPDATE users SET pro_interest=1 WHERE id=?", (uid,)); db.commit(); return build_state(uid)
        if path == "/api/pro/try" and method == "POST":
            if not TEST_MODE: raise ApiError(404, "Not found.")
            db.execute("UPDATE users SET pro=1-pro WHERE id=?", (uid,)); db.commit(); return build_state(uid)
        if path == "/api/checkin/mood" and method == "POST":
            c = db.execute("SELECT * FROM checkins WHERE id=? AND user_id=?", (int(body.get("id", 0) or 0), uid)).fetchone()
            if not c: raise ApiError(404, "Check-in not found.")
            md = int(body.get("mood", c["mood"]) or 0)
            if not 0 <= md <= 5: raise ApiError(400, "Pick a mood.")
            note = str(body.get("note", c["note"] or "")).strip()[:280]
            stk = "".join(ch for ch in str(body.get("sticker", c["sticker"] or "") or "") if ord(ch) > 127)[:8]
            aud = body.get("audience") if body.get("audience") in AUDIENCES else c["audience"]
            db.execute("UPDATE checkins SET mood=?, note=?, sticker=?, audience=? WHERE id=?", (md, note, stk, aud, c["id"])); db.commit(); return {"ok": True, "state": build_state(uid)}
        if path == "/api/checkin/late" and method == "POST":
            h = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (int(body.get("habit_id", 0) or 0), uid)).fetchone()
            if not h: raise ApiError(404, "Habit not found.")
            td = today()
            if not late_ok(uid, h, td): raise ApiError(400, "You can log a missed yesterday once a week, for a habit that existed yesterday.")
            yd = (d2(td) - timedelta(days=1)).isoformat(); base, _ = crew_value(u["crew_id"]); coins = max(1, base // 3)
            md = int(body.get("mood", 0) or 0); md = md if 0 <= md <= 5 else 0
            cur = db.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins,late,mood,note) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                             (uid, h["id"], yd, now(), "late-%s" % secrets.token_hex(8), "Logged the next day", "late", coins, 1, md, str(body.get("note", "")).strip()[:280]))
            db.execute("UPDATE users SET coins=coins+? WHERE id=?", (coins, uid)); farm = None
            if u["simple"]:
                db.execute("UPDATE users SET tokens=tokens+? WHERE id=?", (LATE_TOKENS, uid)); shown, ready = add_stripe(uid)
                farm = {"tokens": LATE_TOKENS, "stripes": shown, "egg_ready": ready}; coins = LATE_TOKENS
            add_event(uid, u["crew_id"], "checkin", "%s logged yesterday: %s" % (u["username"], h["name"])); db.commit()
            return {"ok": True, "coins": coins, "farm": farm, "checkin_id": cur.lastrowid, "state": build_state(uid)}
        if path == "/api/timer/start" and method == "POST":
            hb = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (int(body.get("habit_id", 0) or 0), uid)).fetchone()
            if not hb: raise ApiError(404, "Habit not found.")
            if db.execute("SELECT 1 FROM checkins WHERE habit_id=? AND day=?", (hb["id"], today())).fetchone(): raise ApiError(409, "Already done today. Come back tomorrow.")
            mins = int(body.get("minutes", 0) or 0)
            if mins not in TIMER_MINUTES: raise ApiError(400, "Pick 2, 10, 25 or 50 minutes.")
            db.execute("UPDATE timers SET used=2 WHERE user_id=? AND used=0", (uid,))  # one timer at a time
            db.execute("INSERT INTO timers(user_id,habit_id,started,minutes) VALUES(?,?,?,?)", (uid, hb["id"], now(), mins)); db.commit(); return build_state(uid)
        if path == "/api/timer/cancel" and method == "POST":
            db.execute("UPDATE timers SET used=2 WHERE user_id=? AND used=0", (uid,)); db.commit(); return build_state(uid)
        if path == "/api/checkin" and method == "POST":
            hb = db.execute("SELECT * FROM habits WHERE id=? AND user_id=? AND archived=0", (int(body.get("habit_id", 0) or 0), uid)).fetchone()
            if not hb: raise ApiError(404, "Habit not found.")
            if hb["paused"]: raise ApiError(400, "This habit is paused. Resume it first.")
            td = today()
            if db.execute("SELECT 1 FROM checkins WHERE habit_id=? AND day=?", (hb["id"], td)).fetchone(): raise ApiError(409, "Already done today. Come back tomorrow.")
            img = None; timer_tiny = False; timer_min = 0
            if body.get("timer"):  # proof by focus timer: the server started the clock, so it knows the time really passed
                tm = db.execute("SELECT * FROM timers WHERE id=? AND user_id=? AND habit_id=? AND used=0", (int(body.get("timer") or 0), uid, hb["id"])).fetchone()
                if not tm: raise ApiError(400, "That timer isn't running. Start a new one.")
                left = tm["minutes"] * 60 / TIMER_SCALE - (now() - tm["started"])
                if left > 2: raise ApiError(400, "Not yet: %d:%02d left on your timer." % (int(left) // 60, int(left) % 60))
                db.execute("UPDATE timers SET used=1 WHERE id=?", (tm["id"],))
                sha, ok, reason, mode = "timer-%d" % tm["id"], True, "Focused for %d minutes" % tm["minutes"], "timer"
                timer_tiny = tm["minutes"] < 10; timer_min = tm["minutes"]
            elif not body.get("image") and u["simple"]:  # a plain check: honest, no proof
                sha, ok, reason, mode = "check-%s" % secrets.token_hex(8), True, "Checked in", "check"
            else:
                data = str(body.get("image", ""))
                if "," in data: data = data.split(",", 1)[1]
                try: img = base64.b64decode(data, validate=False)
                except Exception: raise ApiError(400, "Could not read the photo.")
                if len(img) > 2_500_000: raise ApiError(413, "Photo too large.")
                sha = hashlib.sha256(img).hexdigest()
                if db.execute("SELECT 1 FROM checkins WHERE user_id=? AND sha=?", (uid, sha)).fetchone(): raise ApiError(409, "You already used that exact photo. Take a new one.")
                ok, reason, mode = verify_photo(img, hb["name"])
                if not ok: return {"ok": False, "reason": reason, "mode": mode}
            apply_shields(uid); v0 = tick(uid)
            if u["simple"]: apply_absence(uid)
            dset = user_days(uid); first_today = db.execute("SELECT 1 FROM checkins WHERE user_id=? AND day=?", (uid, td)).fetchone() is None
            st_now = streak_of(dset, td) + (0 if td in dset else 1); base, _ = crew_value(u["crew_id"])
            coins = int(round(base * (1 + min(st_now, 30) * 0.02) * (1 + bonus_of(v0))))
            tiny = bool(body.get("tiny")) or timer_tiny
            if tiny and not db.execute("SELECT 1 FROM checkins WHERE user_id=?", (uid,)).fetchone(): tiny = False  # the very first show-up always pays in full
            if tiny: coins = max(1, coins // 2)  # the bad-day version still counts, for half the coins
            md, stk, note, aud = post_fields(body, u)
            db.execute("DELETE FROM skips WHERE habit_id=? AND day=?", (hb["id"], td))
            cur = db.execute("INSERT INTO checkins(user_id,habit_id,day,ts,sha,reason,mode,coins,tiny,minutes,mood,sticker,note,audience) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                             (uid, hb["id"], td, now(), sha, reason, mode, coins, int(tiny), timer_min, md, stk, note, aud))
            if aud != "me": db.execute("UPDATE users SET audience=? WHERE id=?", (aud, uid))
            if first_today and u["crew_id"] and aud != "me":  # friends hear about your first check-in of the day
                for m in db.execute("SELECT id FROM users WHERE crew_id=? AND id!=?", (u["crew_id"], uid)).fetchall():
                    notify(m["id"], "friends", "%s showed up today" % u["username"], "%s: %s. %s is visiting your village!" % (u["username"], hb["name"], u["pet_name"] or "Their pet"), "/")
            chest_on = unlocks_of(u)[0]["chest"] and not u["simple"]  # no chests in the simple app
            if img is not None:
                with open(os.path.join(DATA, "proofs", "%d.jpg" % cur.lastrowid), "wb") as f: f.write(img)
            v = v0; rarity = None; is_new = False; egg = golden = group = None; welcome = 0; hatch = None; sp = None; farm = None
            if u["simple"]:
                real = user_days(uid, shields=False) - {td}; last = max(real) if real else None; missed = (d2(td) - d2(last)).days - 1 if last else 0
                if first_today and missed >= 2: welcome = missed
                counts = plant_counts(uid); reward = TOKENS_PER_HABIT + counts.get("sunflower", 0) * PLANTS["sunflower"]["value"]
                db.execute("UPDATE checkins SET reward=?, claimed=0 WHERE id=?", (reward, cur.lastrowid))
                bonus = []
                if welcome and counts.get("pumpkin"): bonus.append({"why": "Pumpkin patch: welcome-back bonus", "tokens": PLANTS["pumpkin"]["value"]})
                wk = week_key(td); goal = week_goal(uid); wd = week_count(real | {td}, td)
                if (u["golden_week"] or "") != wk and wd >= goal:
                    db.execute("UPDATE users SET golden_week=? WHERE id=?", (wk, uid))
                    bonus.append({"why": "Weekly goal hit", "tokens": WEEKLY_BONUS}); add_event(uid, u["crew_id"], "golden", "%s hit their weekly goal!" % u["username"])
                    if counts.get("beehive"): bonus.append({"why": "Beehive: weekly honey", "tokens": PLANTS["beehive"]["value"]})
                if u["crew_id"] and first_today:
                    c = db.execute("SELECT * FROM crews WHERE id=?", (u["crew_id"],)).fetchone()
                    ms = [m["id"] for m in db.execute("SELECT id FROM users WHERE crew_id=?", (u["crew_id"],))]
                    if c and len(ms) >= 2 and (c["gday"] or "") != td and all(db.execute("SELECT 1 FROM checkins WHERE user_id=? AND day=?", (m, td)).fetchone() for m in ms):
                        db.execute("UPDATE crews SET gday=? WHERE id=?", (td, c["id"])); bonus.append({"why": "Your whole group showed up today", "tokens": GROUP_BONUS})
                        for m in ms:
                            if m == uid: continue
                            db.execute("UPDATE users SET tokens=tokens+? WHERE id=?", (GROUP_BONUS, m))
                            notify(m, "friends", "Everyone showed up today!", "Your whole group did it: +%d tokens for everyone." % GROUP_BONUS, "/")
                        add_event(uid, u["crew_id"], "group", "Everyone showed up today! +%d tokens for the whole group." % GROUP_BONUS)
                if bonus: db.execute("UPDATE users SET tokens=tokens+? WHERE id=?", (sum(x["tokens"] for x in bonus), uid))
                shown, ready = add_stripe(uid)
                farm = {"checkin_id": cur.lastrowid, "reward": reward, "bonus": bonus, "stripes": shown, "egg_ready": ready, "welcome_back": welcome}
            else:
                sp = random.choice([KINDS[b["kind"]]["species"] for b in v["buildings"] if KINDS[b["kind"]].get("species")] or ["panda"])
                v["animals"][sp] += 1
            milestone = None; extra_chests = 1 if first_today and chest_on else 0
            if first_today and st_now in MILESTONES and not db.execute("SELECT 1 FROM milestones WHERE user_id=? AND n=?", (uid, st_now)).fetchone():
                db.execute("INSERT INTO milestones(user_id,n) VALUES(?,?)", (uid, st_now)); milestone = {"days": st_now, "coins": st_now * 5}; extra_chests += 1 if chest_on else 0
                coins += st_now * 5; add_event(uid, u["crew_id"], "milestone", "%s hit a %d-day streak!" % (u["username"], st_now))
            db.execute("UPDATE users SET coins=coins+?, village=?, chests=chests+?, treats=treats+? WHERE id=?", (coins, json.dumps(v), extra_chests, TREATS_PER_SHOWUP if u["simple"] else 0, uid))
            add_event(uid, u["crew_id"], "checkin", "%s showed up: %s%s (+%d coins)" % (u["username"], hb["name"], " (" + reason.lower() + ")" if mode == "timer" else "", coins), cur.lastrowid if img is not None else None); db.commit()
            return {"ok": True, "coins": coins, "tiny": tiny, "reason": reason, "mode": mode, "new_animal": sp, "rarity": rarity, "is_new": is_new, "hatch": hatch, "egg": egg, "golden": golden, "group": group, "welcome_back": welcome, "farm": farm, "checkin_id": cur.lastrowid, "verified": mode in ("timer", "ai", "demo"), "audience": aud, "chest": extra_chests, "milestone": milestone, "state": build_state(uid)}
        if path == "/api/build" and method == "POST":
            st = build_state(uid); kind = body.get("kind"); x, y = body.get("x"), body.get("y")
            if kind not in KINDS: raise ApiError(400, "Unknown building.")
            k = KINDS[kind]
            if x is None and y is None:
                ft = free_tile(norm(json.loads(db.execute("SELECT village FROM users WHERE id=?", (uid,)).fetchone()["village"])))
                if not ft: raise ApiError(400, "No room left on the map.")
                x, y = ft
            if not (isinstance(x, int) and isinstance(y, int) and 0 <= x < COLS and 0 <= y < ROWS) or (x < 3 and y < 2): raise ApiError(400, "Pick a free land tile.")
            if st["user"]["level"] < k["lvl"]: raise ApiError(400, "Reach level %d to unlock the %s." % (k["lvl"], k["name"]))
            if not kind_allowed(u, kind): raise ApiError(400, "The %s unlocks later. Keep showing up." % k["name"])
            vv = st["village"]
            if any(b["x"] == x and b["y"] == y for b in vv["buildings"] + vv["queue"]): raise ApiError(400, "That tile is taken.")
            if vv["slots_used"] >= vv["slots_max"]: raise ApiError(400, "No land left. Win land in the World tab or finish crew projects.")
            if st["user"]["coins"] < k["cost"]: raise ApiError(400, "Not enough coins. Coins come from showing up.")
            v = tick(uid)
            if k["cat"] == "civic": v["queue"].append({"id": v["next_id"], "kind": kind, "x": x, "y": y, "work": 0.0, "need": k["need"]})
            else: v["buildings"].append({"id": v["next_id"], "kind": kind, "x": x, "y": y})
            v["next_id"] += 1
            sp = k.get("species")
            if sp and pop_of(v) < cap_of(v):  # the first animal walks out right away
                v["animals"][sp] += 1
                if sp not in v["seen"]: v["seen"].append(sp); add_event(uid, None, "species", "New species discovered: %s!" % sp)
            db.execute("UPDATE users SET coins=coins-?, village=? WHERE id=?", (k["cost"], json.dumps(v), uid)); db.commit(); return build_state(uid)
        if path == "/api/collect" and method == "POST":
            st = build_state(uid)
            if not st["user"]["checked_today"]: raise ApiError(400, "Show up today first, then collect your market coins.")
            amt = int(st["user"]["bank"])
            if amt < 1: raise ApiError(400, "Nothing to collect yet.")
            db.execute("UPDATE users SET coins=coins+?, bank=bank-? WHERE id=?", (amt, amt, uid)); db.commit(); r = build_state(uid); return {"collected": amt, "state": r}
        if path == "/api/chest/open" and method == "POST":
            if u["chests"] <= 0: raise ApiError(400, "No chest to open. Show up to earn one.")
            tier, coins, shield = roll_chest(); got_shield = shield and u["shields"] < SHIELD_MAX
            db.execute("UPDATE users SET chests=chests-1, coins=coins+?, shields=shields+? WHERE id=?", (coins, 1 if got_shield else 0, uid)); db.commit()
            return {"tier": tier, "coins": coins, "shield": bool(got_shield), "state": build_state(uid)}
        if path == "/api/shield" and method == "POST":
            if u["shields"] >= SHIELD_MAX: raise ApiError(400, "You can hold %d shields." % SHIELD_MAX)
            if u["coins"] < SHIELD_COST: raise ApiError(400, "A shield costs %d coins." % SHIELD_COST)
            db.execute("UPDATE users SET coins=coins-?, shields=shields+1 WHERE id=?", (SHIELD_COST, uid)); db.commit(); return build_state(uid)
        if path == "/api/rush" and method == "POST":
            v = tick(uid)
            if not v["queue"]: raise ApiError(400, "Nothing is being built.")
            q = v["queue"][0]; cost = 0 if u["free_rush"] else int(-(-(q["need"] - q["work"]) // 2))
            if u["coins"] < cost: raise ApiError(400, "Rushing costs %d coins." % cost)
            v["queue"].pop(0); v["buildings"].append({"id": v["next_id"], "kind": q["kind"], "x": q["x"], "y": q["y"]}); v["next_id"] += 1
            db.execute("UPDATE users SET coins=coins-?, free_rush=0, village=? WHERE id=?", (cost, json.dumps(v), uid))
            add_event(uid, u["crew_id"], "built", "Rushed a %s." % KINDS[q["kind"]]["name"]); db.commit(); return build_state(uid)
        if path == "/api/land" and method == "POST":
            cost = 80 * (u["land"] - 2)
            if u["coins"] < cost: raise ApiError(400, "More land costs %d coins." % cost)
            db.execute("UPDATE users SET coins=coins-?, land=land+1 WHERE id=?", (cost, uid)); db.commit(); return build_state(uid)
        if path == "/api/world" and method == "GET":
            td = today(); me_p, me_d, me_done, me_st = defense_of(u, td); out = []
            att_done = db.execute("SELECT 1 FROM attacks WHERE attacker_id=? AND day=?", (uid, td)).fetchone() is not None
            for r in db.execute("SELECT * FROM users ORDER BY id"):
                p, d, done, st = defense_of(r, td); cname = None
                if r["crew_id"]:
                    c = db.execute("SELECT name FROM crews WHERE id=?", (r["crew_id"],)).fetchone(); cname = c["name"] if c else None
                out.append({"id": r["id"], "username": r["username"], "bot": bool(r["is_bot"]), "power": p, "defense": d, "land": r["land"], "streak": st, "done_today": done,
                            "crew": cname, "me": r["id"] == uid, "win_chance": None if r["id"] == uid else win_chance(me_p, d)})
            out.sort(key=lambda r: -r["power"])
            return {"players": out, "can_attack": me_done and not att_done, "reason": ("Show up today to attack." if not me_done else ("You already attacked today." if att_done else "")), "my_power": me_p}
        if path == "/api/attack" and method == "POST":
            td = today(); atk_p, _, atk_done, _ = defense_of(u, td)
            if not atk_done: raise ApiError(400, "Show up today first. Your streak is your army.")
            if db.execute("SELECT 1 FROM attacks WHERE attacker_id=? AND day=?", (uid, td)).fetchone(): raise ApiError(400, "One attack per day.")
            t = db.execute("SELECT * FROM users WHERE id=?", (int(body.get("target", 0) or 0),)).fetchone()
            if not t or t["id"] == uid: raise ApiError(400, "Pick another village.")
            _, dfn, _, _ = defense_of(t, td); rg = random.Random(); a_roll = atk_p * rg.uniform(0.85, 1.15); d_roll = dfn * rg.uniform(0.85, 1.15); won = a_roll > d_roll; loot = 0
            if won:
                loot = min(150, t["coins"] // 10); db.execute("UPDATE users SET coins=coins-?, land=MAX(2,land-1) WHERE id=?", (loot, t["id"]))
                db.execute("UPDATE users SET coins=coins+?, land=land+1 WHERE id=?", (loot, uid))
            db.execute("INSERT INTO attacks(ts,day,attacker_id,defender_id,won,loot) VALUES(?,?,?,?,?,?)", (now(), td, uid, t["id"], int(won), loot))
            add_event(uid, u["crew_id"], "attack", "%s %s %s%s." % (u["username"], "conquered land from" if won else "failed to take land from", t["username"], (" (+%d coins)" % loot) if won else ""))
            if not t["is_bot"]: add_event(t["id"], t["crew_id"], "defense", "%s attacked your village and %s." % (u["username"], "took a tile and %d coins" % loot if won else "was repelled"))
            db.commit(); return {"won": won, "loot": loot, "attack": int(a_roll), "defense": int(d_roll), "target": t["username"], "state": build_state(uid)}
        if path == "/api/crew" and method == "GET": return {"crew": crew_summary(u)}
        if path == "/api/crew/create" and method == "POST":
            if u["crew_id"]: raise ApiError(400, "Leave your current crew first.")
            name = str(body.get("name", "")).strip()[:24]
            if not name: raise ApiError(400, "Name your crew.")
            code = secrets.token_hex(3).upper(); cur = db.execute("INSERT INTO crews(name,code,created) VALUES(?,?,?)", (name, code, now()))
            db.execute("UPDATE users SET crew_id=? WHERE id=?", (cur.lastrowid, uid)); add_event(uid, cur.lastrowid, "crew", "%s started the group." % u["username"]); db.commit(); return {"crew": crew_summary(db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone())}
        if path == "/api/crew/join" and method == "POST":
            if u["crew_id"]: raise ApiError(400, "Leave your current crew first.")
            c = db.execute("SELECT * FROM crews WHERE code=?", (str(body.get("code", "")).strip().upper(),)).fetchone()
            if not c: raise ApiError(404, "No crew with that code.")
            if db.execute("SELECT COUNT(*) c FROM users WHERE crew_id=?", (c["id"],)).fetchone()["c"] >= 5: raise ApiError(400, "That crew is full (5 members).")
            db.execute("UPDATE users SET crew_id=? WHERE id=?", (c["id"], uid)); add_event(uid, c["id"], "crew", "%s joined the group." % u["username"]); db.commit()
            return {"crew": crew_summary(db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone())}
        if path == "/api/crew/leave" and method == "POST":
            db.execute("DELETE FROM crew_votes WHERE user_id=?", (uid,)); db.execute("UPDATE users SET crew_id=NULL WHERE id=?", (uid,)); db.commit(); return {"crew": None}
        if path.startswith("/api/crew/") and not u["crew_id"]: raise ApiError(400, "Join a crew first.")
        if path == "/api/crew/vote" and method == "POST":
            val = int(body.get("value", 0) or 0)
            if not 10 <= val <= 100: raise ApiError(400, "Pick a value from 10 to 100 coins.")
            db.execute("INSERT OR REPLACE INTO crew_votes(crew_id,user_id,value) VALUES(?,?,?)", (u["crew_id"], uid, val)); db.commit(); return {"crew": crew_summary(u)}
        if path == "/api/crew/contribute" and method == "POST":
            amt = int(body.get("amount", 0) or 0)
            if amt <= 0 or amt > u["coins"]: raise ApiError(400, "You don't have that many coins.")
            db.execute("UPDATE users SET coins=coins-? WHERE id=?", (amt, uid)); db.execute("UPDATE crews SET vault=vault+? WHERE id=?", (amt, u["crew_id"]))
            add_event(uid, u["crew_id"], "vault", "%s added %d coins to the Great Wall." % (u["username"], amt))
            c = db.execute("SELECT * FROM crews WHERE id=?", (u["crew_id"],)).fetchone()
            if c["vault"] >= c["goal"]:
                db.execute("UPDATE users SET land=land+1 WHERE crew_id=?", (c["id"],)); db.execute("UPDATE crews SET vault=vault-goal, goal=CAST(goal*1.5 AS INTEGER) WHERE id=?", (c["id"],))
                add_event(uid, c["id"], "wall", "The crew finished a stage of the Great Wall. Every member gains +1 land!")
            db.commit(); return {"crew": crew_summary(db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()), "state": build_state(uid)}
        if path == "/api/crew/nudge" and method == "POST":
            t = db.execute("SELECT * FROM users WHERE id=? AND crew_id=?", (int(body.get("user", 0) or 0), u["crew_id"])).fetchone()
            if not t or t["id"] == uid: raise ApiError(400, "Pick a crewmate.")
            add_event(t["id"], u["crew_id"], "nudge", "%s cheered you on! Your pet misses you." % u["username"])
            notify(t["id"], "friends", "%s cheered you on" % u["username"], "Your pet misses you. One check-in wakes everyone up.", "/"); db.commit(); return {"ok": True}
        raise ApiError(404, "Not found.")

class H(BaseHTTPRequestHandler):
    server_version = "ShowUp/1.0"
    def log_message(self, *a): pass
    def _send(self, status, body, ctype="application/json", extra=None):
        b = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(b))); self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff"); self.send_header("X-Frame-Options", "DENY"); self.send_header("Referrer-Policy", "same-origin")
        if self.headers.get("X-Forwarded-Proto") == "https": self.send_header("Strict-Transport-Security", "max-age=31536000")
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(b)
    def _handle(self, method):
        path = self.path.split("?", 1)[0]
        try:
            if path == "/healthz": return self._send(200, {"ok": True})
            if path.startswith("/api/"):
                body = {}
                if method == "POST":
                    n = int(self.headers.get("Content-Length", "0") or 0)
                    if n > 4_000_000: raise ApiError(413, "Request too large.")
                    try: body = json.loads(self.rfile.read(n) or b"{}")
                    except Exception: raise ApiError(400, "Bad JSON.")
                m = re.fullmatch(r"/api/proof/(\d+)", path)
                if m:
                    with LOCK:
                        u = auth(self); c = db.execute("SELECT * FROM checkins WHERE id=?", (int(m.group(1)),)).fetchone()
                        if not c: raise ApiError(404, "Not found.")
                        owner = db.execute("SELECT crew_id FROM users WHERE id=?", (c["user_id"],)).fetchone()
                        if c["user_id"] != u["id"] and not (u["crew_id"] and owner["crew_id"] == u["crew_id"]): raise ApiError(403, "Not allowed.")
                    fp = os.path.join(DATA, "proofs", "%d.jpg" % c["id"])
                    if not os.path.isfile(fp): raise ApiError(404, "No photo for this check-in.")
                    with open(fp, "rb") as f: return self._send(200, f.read(), "image/jpeg")
                return self._send(200, api(method, path, self, body))
            if method != "GET": raise ApiError(405, "Method not allowed.")
            rel = "index.html" if path in ("/", "") else path.lstrip("/")
            full = os.path.normpath(os.path.join(ROOT, "static", rel))
            if not full.startswith(os.path.join(ROOT, "static")) or not os.path.isfile(full): raise ApiError(404, "Not found.")
            with open(full, "rb") as f: return self._send(200, f.read(), mimetypes.guess_type(full)[0] or "application/octet-stream")
        except ApiError as e: self._send(e.status, {"error": e.msg})
        except Exception as e:
            import traceback; traceback.print_exc(); self._send(500, {"error": "Server error."})
    def do_GET(self): self._handle("GET")
    def do_POST(self): self._handle("POST")

if __name__ == "__main__":
    if TEST_MODE: print("WARNING: TEST_MODE is on (all levels unlocked, +1 day button, 1-minute timers). Turn it off for real users.")
    print("ShowUp running on http://localhost:%d  (AI verification: %s, game speed x%g, timezone UTC%+g)" % (PORT, "ON (" + MODEL + ")" if API_KEY else "OFF (demo mode)", SPEED, TZ))
    threading.Thread(target=reminder_loop, daemon=True).start()
    ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever()
