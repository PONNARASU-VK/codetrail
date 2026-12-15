// THE XP RULE (single source of truth): each UNIQUE solved problem earns XP once.
//   Easy = 10, Medium = 20, Hard = 40
// XP is never stored. It is always calculated from solved rows, so it cannot be duplicated.
export const XP_BY_DIFFICULTY = { Easy: 10, Medium: 20, Hard: 40 };

// Same rule as an SQL fragment, e.g. SUM(xpCase('p')) inside leaderboard queries.
export const xpCase = (alias = 'p') =>
  `(CASE ${alias}.difficulty ${Object.entries(XP_BY_DIFFICULTY)
    .map(([d, xp]) => `WHEN '${d}' THEN ${xp}`).join(' ')} ELSE 0 END)`;

export const calcXp = ({ easy = 0, medium = 0, hard = 0 }) =>
  easy * XP_BY_DIFFICULTY.Easy + medium * XP_BY_DIFFICULTY.Medium + hard * XP_BY_DIFFICULTY.Hard;
