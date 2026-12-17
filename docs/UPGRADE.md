# CodeTrail Upgrade

## New Features

- Interactive 250-problem DSA roadmap across 18 categories.
- Forgot password and password recovery using Brevo.
- Secure account deletion.
- Improved leaderboard retry handling.
- Improved heatmap tooltip visibility.

## Local Verification

- Backend automated tests: 58/58 passed.
- Frontend production build: passed.
- Database migration rehearsal: passed.
- Migration repeatability: verified.
- Transaction rollback: verified.
- Existing user data integrity: verified against the backup.
- Password recovery email delivery: tested locally.
- Account deletion: tested locally.

## Database Migration

Run `npm run db:upgrade` using the reviewed local dataset at `server/db/neetcode-250.json`.

The migration adds new tables and roadmap problems while preserving existing problem IDs and user progress.

Always back up the production database before migration.

Never run database reset, initialization, seed or automated test commands against production.

## Email Configuration

Configure the following environment variables:

- BREVO_API_KEY
- RESET_FROM_EMAIL
- RESET_BASE_URL

Local reset base URL: http://localhost:5173

Production reset base URL: https://codetrail-two.vercel.app

Never commit actual credentials.

## Production Deployment

1. Create a fresh Neon database backup.
2. Execute the additive database migration.
3. Verify existing data and roadmap membership counts.
4. Configure Brevo environment variables in Render.
5. Deploy the backend and frontend.
6. Verify production functionality using disposable test accounts.

## Known Limitations

- Exact official NeetCode roadmap membership and dataset redistribution rights require independent verification.
- The roadmap uses an original graph layout.
- Existing email ownership was not verified during registration.
- Password recovery response timing may differ between registered and unregistered accounts.
- Global email tracking configuration remains unverified.
- Production email delivery, mobile password recovery and final live testing are pending.