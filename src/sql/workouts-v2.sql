-- Add workout history to the catalog-v1 database. Run with stop-on-error.
PRAGMA foreign_keys = ON;

BEGIN IMMEDIATE;

CREATE TEMP TABLE tmd_migration_v2_guard (
  version INTEGER NOT NULL CHECK (version = 1),
  catalog_tables INTEGER NOT NULL CHECK (catalog_tables = 2)
) STRICT;

INSERT INTO tmd_migration_v2_guard
SELECT user_version,
  (SELECT count(*) FROM main.sqlite_schema
   WHERE type = 'table' AND name IN ('exercises', 'muscle_groups'))
FROM pragma_user_version;

DROP TABLE tmd_migration_v2_guard;

CREATE TABLE workouts (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 9007199254740991),
  workout_date TEXT NOT NULL CHECK (
    workout_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    AND date(workout_date, '+0 days') IS workout_date
  ),
  title TEXT,
  notes TEXT
) STRICT;

CREATE INDEX workouts_by_date ON workouts (workout_date, id);

CREATE TABLE workout_exercises (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 9007199254740991),
  workout_id INTEGER NOT NULL REFERENCES workouts (id) ON DELETE CASCADE,
  exercise_id INTEGER NOT NULL REFERENCES exercises (id) ON DELETE RESTRICT,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 9007199254740991),
  notes TEXT,
  UNIQUE (workout_id, position)
) STRICT;

CREATE INDEX workout_exercises_by_exercise ON workout_exercises (exercise_id);

CREATE TABLE workout_sets (
  id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 9007199254740991),
  workout_exercise_id INTEGER NOT NULL REFERENCES workout_exercises (id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 9007199254740991),
  weight_kg REAL CHECK (weight_kg >= 0),
  reps INTEGER CHECK (reps BETWEEN 0 AND 9007199254740991),
  extra_json TEXT NOT NULL DEFAULT '{}' CHECK (
    CASE WHEN json_valid(extra_json) THEN json_type(extra_json) = 'object' ELSE 0 END
  ),
  UNIQUE (workout_exercise_id, position)
) STRICT;

PRAGMA user_version = 2;

COMMIT;
