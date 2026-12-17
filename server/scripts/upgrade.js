import './_env.js';
import {readFileSync} from 'node:fs';
import {pool,withTransaction} from '../src/config/db.js';
try {
 const raw = JSON.parse(
  readFileSync(
    process.argv[2] || new URL('../db/neetcode-250.json', import.meta.url),
    'utf8'
  )
);
 const items=raw.problems;
const expected = {
    'Arrays & Hashing': 22,
    'Two Pointers': 13,
    'Sliding Window': 9,
    'Binary Search': 14,
    'Linked List': 14,
    'Stack': 15,
    'Trees': 23,
    'Tries': 4,
    'Backtracking': 16,
    'Heap / Priority Queue': 12,
    'Graphs': 21,
    'Advanced Graphs': 10,
    '1-D Dynamic Programming': 17,
    '2-D Dynamic Programming': 16,
    'Greedy': 14,
    'Intervals': 7,
    'Bit Manipulation': 10,
    'Math & Geometry': 13
};
 const normalize=url=>{const u=new URL(url);if(u.hostname!=='leetcode.com'||!/^\/problems\/[a-z0-9-]+\/?$/.test(u.pathname))throw Error('Unexpected problem URL');return 'https://leetcode.com'+u.pathname.replace(/\/$/,'')+'/';};
 if(!Array.isArray(items)||items.length!==250||new Set(items.map(p=>normalize(p.leetcode_url))).size!==250)throw Error('Expected 250 unique problems');
 for(const [k,n] of Object.entries(expected))if(items.filter(p=>p.category===k).length!==n)throw Error('Unexpected category count: '+k);
 for(const [k,n] of Object.entries({Easy:60,Medium:155,Hard:35}))if(items.filter(p=>p.difficulty===k).length!==n)throw Error('Unexpected difficulty count: '+k);
 await withTransaction(async db=>{
  await db.query(readFileSync(new URL('../db/upgrade.sql',import.meta.url),'utf8'));
  await db.query("INSERT INTO platforms(name,base_url) VALUES ('LeetCode','https://leetcode.com') ON CONFLICT(name) DO NOTHING");
  const platform=(await db.query("SELECT id FROM platforms WHERE name='LeetCode'")).rows[0].id;
  let added=0;
  for(const [i,p] of items.entries()){
   const url=normalize(p.leetcode_url);
   const existing=await db.query("SELECT id,difficulty FROM problems WHERE rtrim(url,'/')=rtrim($1,'/')",[url]);
   if(existing.rowCount>1)throw Error('Duplicate existing URL: '+url);
   if(existing.rows[0]&&existing.rows[0].difficulty!==p.difficulty)throw Error('Existing difficulty differs: '+url);
   let id=existing.rows[0]?.id;
   if(!id){id=(await db.query('INSERT INTO problems(title,url,platform_id,difficulty) VALUES($1,$2,$3,$4) RETURNING id',[p.name,url,platform,p.difficulty])).rows[0].id;added++;}
   const topic=(await db.query('INSERT INTO topics(name,slug) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id',[p.category,p.category.toLowerCase().replace(/[^a-z0-9]+/g,'-')])).rows[0].id;
   await db.query('INSERT INTO problem_topics(problem_id,topic_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,topic]);
   await db.query('INSERT INTO roadmap_members(problem_id,category,position) VALUES($1,$2,$3) ON CONFLICT(problem_id) DO NOTHING',[id,p.category,i+1]);
  }
  const count=(await db.query('SELECT count(*)::int AS n FROM roadmap_members')).rows[0].n;if(count!==250)throw Error('Unexpected membership count');
  console.log(`Roadmap: 250 members; ${added} new problems.`);
 });
}finally{await pool.end();}
