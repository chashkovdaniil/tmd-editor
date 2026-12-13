PRAGMA foreign_keys = ON;

BEGIN;

CREATE TABLE muscle_groups (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 9007199254740991),
  name TEXT NOT NULL UNIQUE CHECK (name = trim(name) AND length(name) > 0)
) STRICT;

CREATE TABLE exercises (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 9007199254740991),
  name TEXT NOT NULL UNIQUE CHECK (
    name = trim(name) AND length(name) > 0 AND instr(name, char(10)) = 0 AND instr(name, char(13)) = 0
  ),
  muscle_group_id INTEGER REFERENCES muscle_groups (id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  one_rep_max REAL CHECK (one_rep_max >= 0),
  aliases_json TEXT NOT NULL DEFAULT '[]' CHECK (
    CASE WHEN json_valid(aliases_json) THEN json_type(aliases_json) = 'array' ELSE 0 END
  )
) STRICT;

CREATE INDEX exercises_muscle_group_idx ON exercises (muscle_group_id);
PRAGMA user_version = 1;

COMMIT;
