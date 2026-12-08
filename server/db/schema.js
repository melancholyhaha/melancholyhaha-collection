// 全量建表 SQL（幂等，各业务阶段随实现启用）
export const SCHEMA_VERSION = 18

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  rule TEXT NOT NULL,
  lead_minutes INTEGER NOT NULL DEFAULT 0,
  ref_type TEXT,
  ref_id INTEGER,
  enabled INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS notification_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reminder_id INTEGER,
  type TEXT,
  title TEXT,
  trigger_key TEXT UNIQUE,
  fire_at TEXT,
  created_at TEXT,
  ack INTEGER NOT NULL DEFAULT 0,
  ack_at TEXT
);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  classroom TEXT DEFAULT '',
  teacher TEXT DEFAULT '',
  weekday INTEGER NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  week_type TEXT NOT NULL DEFAULT 'all',
  week_start INTEGER DEFAULT 1,
  week_end INTEGER DEFAULT 20,
  color TEXT DEFAULT '#409EFF',
  sections TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  due_at TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  client_id TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  exam_date TEXT NOT NULL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at TEXT,
  schedule TEXT,
  start_date TEXT,
  end_date TEXT,
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS habit_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  UNIQUE(habit_id, date)
);
CREATE TABLE IF NOT EXISTS pomodoros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  todo_id INTEGER,
  started_at TEXT,
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS grade_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course TEXT NOT NULL,
  credit REAL NOT NULL,
  score REAL NOT NULL,
  category TEXT DEFAULT 'required',
  term TEXT DEFAULT '',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS competitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'competition',
  status TEXT DEFAULT 'preparing',
  target_date TEXT,
  progress INTEGER DEFAULT 0,
  note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS milestones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_name TEXT NOT NULL,
  node_name TEXT NOT NULL,
  node_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  sort INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS expense_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL,
  category TEXT NOT NULL,
  note TEXT DEFAULT '',
  date TEXT NOT NULL,
  created_at TEXT,
  source TEXT DEFAULT 'manual',
  ref_id INTEGER
);
CREATE TABLE IF NOT EXISTS budgets (
  category TEXT PRIMARY KEY,
  monthly_limit REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS income_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL,
  kind TEXT NOT NULL,
  note TEXT DEFAULT '',
  date TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  monthly_fee REAL DEFAULT 0,
  next_charge_date TEXT,
  note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS aa_bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  total REAL NOT NULL,
  paid_by TEXT NOT NULL,
  members TEXT NOT NULL,
  my_share REAL DEFAULT 0,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS workout_plan (
  weekday INTEGER PRIMARY KEY,
  part TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  part TEXT NOT NULL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS workout_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exercise_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  sets INTEGER NOT NULL DEFAULT 1,
  reps INTEGER NOT NULL DEFAULT 1,
  weight REAL NOT NULL DEFAULT 0,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS prs (
  exercise_id INTEGER PRIMARY KEY,
  weight REAL NOT NULL,
  reps INTEGER NOT NULL DEFAULT 1,
  date TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS body_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  weight REAL,
  bodyfat REAL,
  measure TEXT DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS workout_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  feeling TEXT DEFAULT '',
  soreness TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS food_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meal TEXT NOT NULL,
  name TEXT NOT NULL,
  calories REAL DEFAULT 0,
  protein REAL DEFAULT 0,
  date TEXT NOT NULL,
  source TEXT DEFAULT 'manual',
  photo TEXT,
  portion TEXT DEFAULT '',
  note TEXT DEFAULT '',
  carbs REAL DEFAULT 0,
  fat REAL DEFAULT 0,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS nutrition_goals (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  mode TEXT DEFAULT 'gain',
  weight REAL DEFAULT 60,
  target_calories REAL DEFAULT 2200,
  target_protein REAL DEFAULT 96,
  height REAL DEFAULT 170,
  target_carbs REAL DEFAULT 250,
  target_fat REAL DEFAULT 60
);
CREATE TABLE IF NOT EXISTS shopping_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'playing',
  total_minutes INTEGER NOT NULL DEFAULT 0,
  platform TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS game_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS shows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  season INTEGER DEFAULT 1,
  episode INTEGER DEFAULT 0,
  note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS wishlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  note TEXT DEFAULT '',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS medications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  dose TEXT DEFAULT '',
  times TEXT NOT NULL DEFAULT '[]',
  member TEXT NOT NULL DEFAULT '妈妈'
);
CREATE TABLE IF NOT EXISTS med_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  med_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  time_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  UNIQUE(med_id, date, time_label)
);
CREATE TABLE IF NOT EXISTS health_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  value REAL NOT NULL,
  date TEXT NOT NULL,
  member TEXT NOT NULL DEFAULT '妈妈',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS checkup_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file TEXT NOT NULL,
  note TEXT DEFAULT '',
  date TEXT,
  member TEXT NOT NULL DEFAULT '妈妈',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS peace_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member TEXT NOT NULL DEFAULT '妈妈',
  date TEXT NOT NULL,
  note TEXT DEFAULT '',
  created_at TEXT,
  UNIQUE(member, date)
);
CREATE TABLE IF NOT EXISTS emergency_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  member TEXT NOT NULL DEFAULT '妈妈'
);
CREATE TABLE IF NOT EXISTS steps_sleep (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  steps INTEGER,
  sleep_hours REAL,
  member TEXT NOT NULL DEFAULT '妈妈'
);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  expire_date TEXT,
  note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT '',
  location TEXT DEFAULT '',
  warranty_until TEXT,
  receipt_file TEXT,
  note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS campus_card_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  amount REAL NOT NULL,
  kind TEXT NOT NULL DEFAULT 'consume',
  balance REAL,
  manual INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS travel_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS travel_packs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template_name TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT DEFAULT 'train',
  info TEXT DEFAULT '',
  file TEXT,
  date TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS diaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  content TEXT DEFAULT '',
  mood INTEGER DEFAULT 3,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'music',
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  url TEXT DEFAULT '',
  cover TEXT DEFAULT '',
  note TEXT DEFAULT '',
  rating INTEGER DEFAULT 0,
  play_count INTEGER DEFAULT 0,
  last_active TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS stickers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'image',
  src TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  w REAL NOT NULL DEFAULT 80,
  rotate REAL NOT NULL DEFAULT 0,
  z INTEGER NOT NULL DEFAULT 1,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS agenda_order (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  date       TEXT NOT NULL,
  item_key   TEXT NOT NULL,
  seq        INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(date, item_key)
);
CREATE INDEX IF NOT EXISTS idx_agenda_date ON agenda_order(date);
CREATE TABLE IF NOT EXISTS course_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  course_id INTEGER NOT NULL,
  section_index INTEGER DEFAULT 0,
  kind TEXT NOT NULL,
  value TEXT DEFAULT '',
  UNIQUE(date, course_id, section_index, kind)
);
`