# CodeTrail — DSA Progress Tracker

CodeTrail is a full-stack web application designed to help developers track their Data Structures and Algorithms (DSA) learning journey.

Explore an interactive 250-problem roadmap, track solved problems, maintain daily streaks, earn XP and achievements, write revision notes, and compete on leaderboards.

**Live Website:** [https://codetrail-two.vercel.app/](https://codetrail-two.vercel.app/)

**Tech Stack:** PostgreSQL · Express.js · React.js · Node.js (PERN)

Built using plain JavaScript and CSS without TypeScript or external UI frameworks.

## Features

### Authentication and Account Management

- User registration and login.
- Secure password hashing using bcrypt.
- Database-backed cookie sessions.
- Forgot password and email-based password recovery using Brevo.
- Secure, single-use password reset tokens with a 30-minute expiration.
- Existing session invalidation after password reset.
- Permanent account deletion with password confirmation.
- Automatic removal of associated user data upon account deletion.

### Interactive DSA Roadmap

- 250 curated roadmap problems across 18 categories.
- Interactive, connected topic-based roadmap.
- Expandable Easy, Medium and Hard problem sections.
- Zoom in, zoom out and fit-to-view controls.
- Integration with individual problem tracking.
- Real-time progress updates based on saved problem status.

| Difficulty | Problems |
|---|---:|
| Easy | 60 |
| Medium | 155 |
| Hard | 35 |
| **Total** | **250** |

### Problem Catalogue and Progress Tracking

- Search, filter, sort and paginate problems.
- Filter by difficulty, topic, platform and completion status.
- External coding platform links.
- Individual problem tracking with:
  - Completion status
  - Programming language
  - Techniques used
  - Solution approach
  - Revision notes
  - Time complexity
  - Space complexity
  - Solved date

### Personal Dashboard

- Total solved problems.
- Difficulty-wise progress.
- Topic-wise progress.
- Current and longest streaks.
- Experience points (XP).
- Interactive 12-month activity heatmap.
- Recent problem-solving activity.
- Achievement badges and milestones.

### Leaderboard

- Daily, weekly, monthly and all-time rankings.
- Rankings based on unique solved problems and XP.
- Public profiles only.
- Automatic retry mechanism for temporary API connection failures.

### Developer Profiles

- Private-by-default developer profiles.
- Preset profile avatars.
- Public profile visibility controls.
- Add, edit or remove LeetCode profile links.
- Validated external profile links.
- Account deletion controls.

### Admin Panel

- Create, update and delete problems.
- Manage DSA topics.
- Manage coding platforms.
- Server-side administrator authorization.
- Database constraint protection for referenced records.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| Programming Language | JavaScript |
| Styling | Plain CSS |
| Build Tool | Vite |
| Authentication | Database-backed cookie sessions |
| Password Hashing | bcrypt |
| Email Service | Brevo Transactional Email API |
| API Architecture | REST API |
| Version Control | Git and GitHub |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Cloud Database | Neon PostgreSQL |
| Testing | Node.js Test Runner |

## System Architecture

```text
                 Users
                   |
                 HTTPS
                   |
           Vercel Frontend
            React + Vite
                   |
                REST API
                   |
            Render Backend
          Node.js + Express
              /         \
             /           \
    Neon PostgreSQL     Brevo API
       Database        Email Service
```

GitHub provides source control and deployment integration with Vercel and Render.

## DSA Roadmap Categories

| Category | Problems |
|---|---:|
| Arrays & Hashing | 22 |
| Two Pointers | 13 |
| Sliding Window | 9 |
| Stack | 14 |
| Binary Search | 14 |
| Linked List | 14 |
| Trees | 23 |
| Tries | 4 |
| Heap / Priority Queue | 12 |
| Backtracking | 17 |
| Graphs | 21 |
| Advanced Graphs | 10 |
| 1-D Dynamic Programming | 17 |
| 2-D Dynamic Programming | 16 |
| Greedy | 14 |
| Intervals | 7 |
| Bit Manipulation | 10 |
| Math & Geometry | 13 |
| **Total** | **250** |

The production problem catalogue contains 258 problems, including the 250 interactive roadmap problems and additional existing problems.

## Application Rules

All application rules are enforced by the server and database rather than trusting values supplied by the browser.

- **Unique Progress:** One progress record per user per problem using `UNIQUE (user_id, problem_id)`.
- **XP System:** Easy problems award 10 XP, Medium problems award 20 XP, and Hard problems award 40 XP. XP is calculated from database records.
- **Daily Streak:** A day becomes active when a user newly solves at least one problem.
- **Duplicate Protection:** Saving an already solved problem does not award additional credit. Un-solving and re-solving does not generate a second activity credit.
- **Streak Continuity:** A streak remains active until the end of the following day.
- **Time Zone:** All activity calculations use IST (`Asia/Kolkata`). Weeks start on Monday.
- **Achievements:** Badges are awarded at 10, 20, 30, 40, 50, 100, 200 and 500 solved problems.
- **Leaderboard:** Rankings are based on unique solved problems within the selected period, followed by XP.
- **Privacy:** Only public profiles appear on leaderboards.
- **Password Recovery:** Reset tokens expire after 30 minutes and can only be used once.
- **Account Deletion:** Requires current password verification and removes associated user records within a database transaction.

## Project Structure

```text
codetrail/
│
├── client/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Landing.jsx
│   │   │   ├── Auth.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Roadmap.jsx
│   │   │   ├── TopicRoadmap.jsx
│   │   │   ├── ProblemDetail.jsx
│   │   │   ├── Leaderboard.jsx
│   │   │   ├── Profile.jsx
│   │   │   ├── PublicProfile.jsx
│   │   │   └── Admin.jsx
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── context/
│   │   ├── styles/
│   │   └── App.jsx
│   └── vercel.json
│
├── server/
│   ├── db/
│   │   ├── schema.sql
│   │   ├── seedData.js
│   │   ├── streak_prototype.sql
│   │   └── upgrade.sql
│   ├── scripts/
│   │   ├── init-db.js
│   │   ├── seed.js
│   │   ├── create-admin.js
│   │   ├── upgrade.js
│   │   └── load-test.js
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── .env.example
│   └── .env.test.example
│
├── docs/
├── e2e/
├── .gitignore
└── README.md
```

## Database Design

CodeTrail uses a relational PostgreSQL database containing 15 tables.

| Table | Purpose |
|---|---|
| `users` | User accounts and authentication |
| `user_settings` | Profile and privacy settings |
| `platforms` | External coding platforms |
| `topics` | DSA topics |
| `problems` | Problem catalogue |
| `problem_topics` | Problem-to-topic relationships |
| `user_problem_progress` | Individual problem progress |
| `techniques` | Problem-solving techniques |
| `progress_techniques` | Techniques associated with progress |
| `achievements` | Achievement definitions |
| `user_achievements` | User-earned achievements |
| `user_daily_activity` | Daily problem-solving activity |
| `user_sessions` | Database-backed login sessions |
| `password_reset_tokens` | Hashed password recovery tokens |
| `roadmap_members` | Interactive roadmap membership and ordering |

Database features include:

- Primary and foreign keys.
- Unique constraints.
- Relational mappings.
- Cascading deletion.
- Parameterized SQL queries.
- Database transactions.
- Connection pooling.
- Additive schema migrations.

Schema: [server/db/schema.sql](server/db/schema.sql)

Migration: [server/db/upgrade.sql](server/db/upgrade.sql)

## API Overview

| Area | Functionality |
|---|---|
| Authentication | Registration, login, logout and current session |
| Account Recovery | Forgot password and password reset |
| Account Management | Password-confirmed account deletion |
| Profile | Profile management, privacy and LeetCode links |
| Catalogue | Problem listing, filtering and problem details |
| Roadmap | Interactive roadmap data and membership |
| Progress | Create, update, retrieve and remove progress |
| Dashboard | Statistics, streaks, XP and achievements |
| Leaderboard | Period-based user rankings |
| Admin | Problem, topic and platform management |
| Health | Backend and database health verification |

Existing core endpoints include:

| Method | Endpoint |
|---|---|
| POST | `/api/auth/register` |
| POST | `/api/auth/login` |
| POST | `/api/auth/logout` |
| GET | `/api/auth/me` |
| GET / PATCH | `/api/profile/me` |
| PUT / DELETE | `/api/profile/me/leetcode` |
| GET | `/api/users/:username` |
| GET | `/api/meta` |
| GET | `/api/problems` |
| GET | `/api/problems/:id` |
| GET | `/api/progress` |
| PUT / DELETE | `/api/progress/:problemId` |
| GET | `/api/dashboard` |
| GET | `/api/leaderboard` |
| GET | `/api/health` |

Account recovery and deletion routes are implemented in [server/src/routes/account.js](server/src/routes/account.js).

## Security

CodeTrail implements multiple layers of application security:

- bcrypt password hashing with a cost factor of 10.
- HTTP-only session cookies.
- Secure cookies in production.
- SameSite cookie protection.
- Session regeneration during login.
- Database-backed session storage.
- Parameterized SQL queries to prevent SQL injection.
- Server-side input validation.
- Whitelisted sorting and filtering values.
- Login attempt restrictions and API rate limiting.
- CSRF origin validation.
- CORS origin allow-list.
- Helmet HTTP security headers.
- Database-backed administrator role verification.
- Private-by-default developer profiles.
- Cryptographically generated password reset tokens.
- SHA-256 hashing of password reset tokens before database storage.
- Single-use, time-limited password recovery tokens.
- Generic password recovery responses to reduce account enumeration.
- Session invalidation after password reset.
- Password-confirmed, transactional account deletion.
- Environment-based secret management.

## Run Locally

### Prerequisites

- Node.js 20 or later
- PostgreSQL 14 or later
- npm
- Git
- Brevo account and API key for password recovery functionality

### 1. Clone the Repository

```bash
git clone https://github.com/PONNARASU-VK/codetrail.git
cd codetrail
```

### 2. Create PostgreSQL Databases

Run the following commands using PostgreSQL:

```sql
CREATE USER codetrail WITH PASSWORD 'choose_a_password';

CREATE DATABASE codetrail_dev OWNER codetrail;

CREATE DATABASE codetrail_test OWNER codetrail;
```

The test database is required only when running automated tests.

### 3. Configure the Backend

```bash
cd server
npm install
```

Create a `.env` file using `.env.example` as a template.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux / macOS:

```bash
cp .env.example .env
```

Configure the required environment variables.

```env
NODE_ENV=development
PORT=4000

DATABASE_URL=postgresql://codetrail:your_password@localhost:5432/codetrail_dev

SESSION_SECRET=your_long_random_session_secret

CLIENT_ORIGIN=http://localhost:5173

DB_SSL=false

BREVO_API_KEY=your_brevo_api_key
RESET_FROM_EMAIL=your_verified_sender_email
RESET_BASE_URL=http://localhost:5173
```

Generate a secure session secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Initialize the database:

```bash
npm run db:init
```

This creates the database schema and loads the original seed catalogue, topics and achievements.

Create an administrator account if required:

```bash
npm run create-admin
```

### 4. Import the Interactive Roadmap

The third-party roadmap dataset is intentionally excluded from the public Git repository.

Obtain an authorized, compatible roadmap JSON dataset and place it at:

```text
server/db/neetcode-250.json
```

Run the additive database migration:

```bash
npm run db:upgrade
```

The migration validates the dataset, reuses existing problem records where applicable and adds missing roadmap problems without resetting existing user data.

See [docs/UPGRADE.md](docs/UPGRADE.md) for migration details.

### 5. Start the Backend

```bash
npm run dev
```

Backend URL:

```text
http://localhost:4000
```

### 6. Configure and Start the Frontend

Open a new terminal from the project root:

```bash
cd client
npm install
npm run dev
```

Frontend URL:

```text
http://localhost:5173
```

Vite proxies local `/api` requests to the Express backend.

## Email Integration

CodeTrail uses the Brevo Transactional Email API for password recovery.

The password recovery workflow:

1. The user submits their registered email address.
2. The backend generates a cryptographically secure reset token.
3. The token is hashed and stored in PostgreSQL.
4. Brevo sends the password reset link to the user's email address.
5. The user opens the link and enters a new password.
6. The backend validates the token and securely updates the password.
7. The token is consumed and existing login sessions are invalidated.

Reset links expire after 30 minutes.

For production, configure `RESET_BASE_URL` with the deployed frontend URL.

Never commit API keys, database credentials or session secrets to GitHub.

## Testing

CodeTrail includes automated backend integration tests using a real PostgreSQL database.

### Test Coverage

- Authentication
- User registration and login
- Profile management
- Problem catalogue
- Progress tracking
- Leaderboard
- Administrator authorization
- Password recovery
- Account deletion
- Session invalidation

### Run Automated Tests

```bash
cd server
```

Windows PowerShell:

```powershell
Copy-Item .env.test.example .env.test
```

Linux / macOS:

```bash
cp .env.test.example .env.test
```

Configure `.env.test` to use the dedicated `codetrail_test` database.

```bash
npm test
```

**Warning:** Running `npm test` resets the configured test database. Never use production database credentials or a database containing important user data.

### Latest Verification Results

| Verification | Result |
|---|---|
| Backend automated tests | 58/58 passed |
| Frontend production build | Passed |
| Database migration rehearsal | Passed |
| Migration repeatability | Passed |
| Transaction rollback verification | Passed |
| Production data integrity checks | Passed |
| Manual production functionality checks | 20/20 passed |

Optional browser tests: [e2e/README.md](e2e/README.md)

Load testing documentation: [docs/LOAD_TEST.md](docs/LOAD_TEST.md)

## Production Deployment

CodeTrail is deployed using cloud-hosted services.

| Service | Purpose |
|---|---|
| Vercel | React frontend hosting |
| Render | Express backend hosting |
| Neon | PostgreSQL cloud database |
| Brevo | Transactional email delivery |
| GitHub | Source control and deployment integration |

**Live Application:** https://codetrail-two.vercel.app/

**Backend Health Endpoint:** https://codetrail-api-je0i.onrender.com/api/health

### Production Database Migration

The upgraded database was deployed using an additive migration rather than resetting the existing database.

Migration verification included:

- Production database backup.
- Backup restoration into an isolated rehearsal database.
- Migration rehearsal.
- Repeatability testing.
- Transaction rollback testing.
- Pre-migration and post-migration record counts.
- Existing user data fingerprint comparisons.
- Roadmap category and difficulty validation.

At the time of migration:

| Metric | Before | After |
|---|---:|---:|
| User accounts | 6 | 6 |
| User progress records | 12 | 12 |
| Total problems | 117 | 258 |
| Database tables | 13 | 15 |
| Interactive roadmap members | 0 | 250 |

Existing user accounts, password hashes, settings, progress records, sessions, daily activity and original problem records were verified as unchanged during the migration.

Never run database reset, initialization, seed or automated test commands against the production database.

## Libraries

### Backend

- `express`
- `pg`
- `express-session`
- `connect-pg-simple`
- `bcrypt`
- `helmet`
- `express-rate-limit`
- `dotenv`

### Frontend

- `react`
- `react-dom`
- `react-router-dom`
- `vite`

The dashboard visualizations, heatmap, progress indicators, interactive roadmap and UI effects are implemented using JavaScript, React and CSS without external charting or UI frameworks.

## Documentation

| Document | Description |
|---|---|
| [PLAN.md](docs/PLAN.md) | Application planning and database design |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Cloud deployment instructions |
| [GITHUB.md](docs/GITHUB.md) | GitHub setup and workflow |
| [LOAD_TEST.md](docs/LOAD_TEST.md) | Load testing instructions |
| [UPGRADE.md](docs/UPGRADE.md) | Upgrade and migration documentation |
| [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) | Third-party dataset attribution |

## Known Limitations

- Free-tier backend hosting may experience cold-start delays.
- Problem submissions on external coding platforms are not automatically synchronized.
- Problem completion is manually tracked by users.
- Registration email ownership verification is not currently implemented.
- Email delivery depends on Brevo availability, sending limits and spam filtering.
- Password recovery timing may differ between registered and unregistered email addresses.
- Comprehensive security auditing and production load testing remain future improvements.
- Exact official roadmap membership and third-party public display permissions have not been independently verified.

## Future Enhancements

- Registration email verification.
- OAuth-based authentication.
- Additional DSA roadmaps.
- Advanced learning analytics.
- Personalized problem recommendations.
- Revision reminders.
- Dark and light theme customization.
- Enhanced mobile experience.
- Additional automated browser tests.
- External coding platform integrations where supported by authorized APIs.

## Third-Party Attribution

The interactive roadmap uses problem metadata from a third-party NeetCode 250 dataset.

Source: https://github.com/ascherj/neetcode-250-guide

The source repository declares an MIT license in its README. The dataset itself is excluded from this repository, and third-party display and redistribution permissions have not been independently verified.

CodeTrail is an independent educational project and is not affiliated with, endorsed by or sponsored by NeetCode, LeetCode or GeeksforGeeks.

See [docs/THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md) for additional information.

---

**CodeTrail — Track. Practice. Improve.**
