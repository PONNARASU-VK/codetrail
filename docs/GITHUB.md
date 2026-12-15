# Git and GitHub, step by step

## One-time setup
```bash
git config --global user.name  "Your Name"          # who your commits are from
git config --global user.email "you@example.com"    # use the same email as your GitHub account
```

## Put the project on GitHub
1. On github.com click **New repository**. Name it `codetrail`. Leave "Add README / .gitignore" **unticked** (the project has them). Choose Public or Private. Create.
2. In your project folder (the one containing `server/` and `client/`):
```bash
git init                                   # start tracking this folder (skip if a .git folder already exists)
git branch -M main                         # name the main branch "main"
git status                                 # CHECK: .env must NOT be listed. If it is, stop and read "Safety check" below.
git add .                                  # stage every file for the next snapshot
git commit -m "Initial commit: CodeTrail"  # save the snapshot
git remote add origin https://github.com/YOUR-USER/codetrail.git   # tell Git where GitHub's copy lives
git push -u origin main                    # upload; -u remembers this link for next time
```
GitHub asks you to sign in. Passwords are not accepted for pushing; use the browser sign-in popup (Git Credential Manager) or a Personal Access Token.

## Safety check before every push
```bash
git ls-files | grep -i env       # should list ONLY server/.env.example and server/.env.test.example
```
`.env` files hold your database password and session secret and are ignored by `.gitignore`.
**If you ever commit a secret by accident:** assume it is public. Change the password / secret at its source (Neon, your SESSION_SECRET) first; deleting the file afterwards does not remove it from history.

## Everyday workflow
```bash
git status                  # what changed?
git add .                   # stage changes   (or: git add path/to/file)
git commit -m "Short message saying what and why"
git push                    # upload
git pull                    # download changes made elsewhere (do this before you start working on a different computer)
git log --oneline           # history, one line per commit
git diff                    # exact line changes not yet staged
```
Commit after each working step (for example "Add leaderboard page"), not once at the end.

## Handy extras
```bash
git switch -c feature/xp-bonus     # try something on a separate branch
git switch main                    # go back
git merge feature/xp-bonus         # bring the branch's work into main
git restore path/to/file           # throw away uncommitted edits to a file (cannot be undone)
```

## Common errors
| Message | Meaning and fix |
|---|---|
| `Author identity unknown` | Run the two `git config --global` commands above, then commit again. |
| `fatal: not a git repository` | You are in the wrong folder. `cd` into the project root, or run `git init`. |
| `remote origin already exists` | `git remote set-url origin https://github.com/YOUR-USER/codetrail.git` |
| `Updates were rejected ... fetch first` | GitHub has commits you lack. `git pull --rebase origin main`, then `git push`. |
| `refusing to merge unrelated histories` | You created the GitHub repo with a README. `git pull origin main --allow-unrelated-histories`, resolve, push. |
| `Authentication failed` / `403` | Sign in again via the browser popup, or create a Personal Access Token (GitHub > Settings > Developer settings) and use it as the password. |
| `CONFLICT (content)` after pull | Open the file, keep the right lines, delete the `<<<<<<<`, `=======`, `>>>>>>>` markers, then `git add file` and `git commit`. |
| A big folder (`node_modules`) shows in `git status` | It should be ignored. Check `.gitignore` contains `node_modules/`; if it was already committed: `git rm -r --cached node_modules`. |
