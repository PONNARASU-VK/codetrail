-- Streak = consecutive active days. Trick: (date - row_number) is constant within a run of consecutive days.
-- $1 = user id, $2 = "today" in the user's own timezone
WITH days AS (
  SELECT activity_date AS d,
         activity_date - (ROW_NUMBER() OVER (ORDER BY activity_date))::int AS grp
  FROM user_daily_activity WHERE user_id = $1
),
runs AS (
  SELECT MIN(d) AS run_start, MAX(d) AS run_end, COUNT(*)::int AS len FROM days GROUP BY grp
)
SELECT
  COALESCE(MAX(len), 0) AS longest_streak,
  -- current streak only counts if the last active day is today or yesterday (grace until midnight)
  COALESCE(MAX(len) FILTER (WHERE run_end >= $2::date - 1), 0) AS current_streak
FROM runs;
