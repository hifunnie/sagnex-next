import type { DatabaseSync } from "node:sqlite";

export interface Migration {
  name: string;
  up: (db: DatabaseSync) => void;
}

const FIRST_TABLES = `
CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  archivedAt TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  rev INTEGER NOT NULL
) STRICT;

CREATE TABLE streams (
  id TEXT PRIMARY KEY,
  cardId TEXT NOT NULL REFERENCES cards(id),
  title TEXT,
  description TEXT,
  archivedAt TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  rev INTEGER NOT NULL
) STRICT;
CREATE INDEX streams_by_card ON streams(cardId);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  streamId TEXT NOT NULL REFERENCES streams(id),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'paused', 'done')),
  priority TEXT NOT NULL CHECK (priority IN ('high', 'normal', 'low')),
  dueAt TEXT,
  completedAt TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  rev INTEGER NOT NULL,
  CHECK ((status = 'done') = (completedAt IS NOT NULL))
) STRICT;
CREATE INDEX tasks_by_stream ON tasks(streamId);

CREATE TABLE status_events (
  id TEXT PRIMARY KEY,
  taskId TEXT NOT NULL REFERENCES tasks(id),
  seq INTEGER NOT NULL,
  fromStatus TEXT NOT NULL,
  toStatus TEXT NOT NULL,
  "desc" TEXT,
  occurredAt TEXT NOT NULL,
  batchId TEXT,
  rev INTEGER NOT NULL,
  UNIQUE (taskId, seq)
) STRICT;

CREATE TABLE hard_links (
  fromTaskId TEXT NOT NULL REFERENCES tasks(id),
  toTaskId TEXT NOT NULL REFERENCES tasks(id),
  createdAt TEXT NOT NULL,
  PRIMARY KEY (fromTaskId, toTaskId),
  CHECK (fromTaskId <> toTaskId)
) STRICT;
CREATE INDEX hard_links_by_target ON hard_links(toTaskId);

CREATE TABLE soft_links (
  id TEXT PRIMARY KEY,
  fromType TEXT NOT NULL CHECK (fromType IN ('card', 'stream', 'task')),
  fromId TEXT NOT NULL,
  toType TEXT NOT NULL CHECK (toType IN ('card', 'stream', 'task')),
  toId TEXT NOT NULL,
  description TEXT,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  rev INTEGER NOT NULL
) STRICT;
-- 软关联不分方向：甲和乙、乙和甲只能有一个
CREATE UNIQUE INDEX soft_links_pair ON soft_links(
  min(fromType || ' ' || fromId, toType || ' ' || toId),
  max(fromType || ' ' || fromId, toType || ' ' || toId)
);
CREATE INDEX soft_links_by_target ON soft_links(toType, toId);

CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  targetType TEXT NOT NULL CHECK (targetType IN ('card', 'stream', 'task')),
  targetId TEXT NOT NULL,
  content TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT,
  rev INTEGER NOT NULL
) STRICT;
CREATE INDEX notes_by_target ON notes(targetType, targetId);

CREATE TABLE tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  rev INTEGER NOT NULL
) STRICT;

CREATE TABLE card_tags (
  cardId TEXT NOT NULL REFERENCES cards(id),
  tagId TEXT NOT NULL REFERENCES tags(id),
  createdAt TEXT NOT NULL,
  PRIMARY KEY (cardId, tagId)
) STRICT;
CREATE INDEX card_tags_by_tag ON card_tags(tagId);

CREATE TABLE saved_filters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  filter TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  rev INTEGER NOT NULL
) STRICT;

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
`;

/**
 * 数据库的升级步骤，第几个就是第几版。
 * 已经发布过的步骤不能再改，要改结构就在末尾加一步。
 */
export const MIGRATIONS: readonly Migration[] = [
  { name: "建立全部数据表", up: (db) => db.exec(FIRST_TABLES) },
  // 从这一版起，一条任务流里的任务可以没有先后，旧版程序打不开。
  { name: "先后可以写说明", up: (db) => db.exec("ALTER TABLE hard_links ADD COLUMN description TEXT") },
];
