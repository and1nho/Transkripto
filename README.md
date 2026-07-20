# Transkripto

Manage Islamic lecture transcription projects through a fixed 6-stage editorial
workflow, with Google Drive document storage, role-based access, and a full
activity log.

## Tech stack

- **Frontend:** Next.js 14 (App Router), React, TypeScript, Tailwind CSS
- **Backend:** Next.js API routes (`src/app/api/**`)
- **Database:** PostgreSQL + Prisma ORM
- **Auth:** NextAuth — Google OAuth + Email/Password (Credentials provider)
- **Storage:** Google Drive (service account), Drive file IDs stored in Postgres
- **AI:** Provider-agnostic integration stubs in `src/lib/ai.ts`

## Getting started

```bash
npm install
cp .env.example .env      # fill in DATABASE_URL, NEXTAUTH_SECRET, Google creds
npx prisma migrate dev --name init
npm run prisma:seed        # creates an admin (admin@transkripto.local / ChangeMe123!)
npm run dev
```

Open http://localhost:3000 and sign in with the seeded admin account, or with Google.

### Environment variables

See `.env.example`. You need at minimum:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `NEXTAUTH_SECRET` | Random secret for session signing (`openssl rand -base64 32`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth login |
| `GOOGLE_DRIVE_CLIENT_EMAIL` / `GOOGLE_DRIVE_PRIVATE_KEY` | Service account for Drive storage |
| `GOOGLE_DRIVE_ROOT_FOLDER_ID` | Parent Drive folder all project folders live under |
| `AI_TRANSCRIPTION_API_*` / `AI_EDITING_API_*` | Fill in once an AI provider is chosen |

Document upload/versioning works even without Drive configured — it degrades
gracefully and just leaves `fileUrl` empty until credentials are added, so the
workflow (stage completion, activity log, assignment) is never blocked on
storage setup.

## Architecture

```
prisma/schema.prisma      Users, Projects, DocumentVersion, ActivityLog, StageHistory, Notification
src/lib/workflow.ts        Single source of truth for the 6-stage order & transitions
src/lib/auth.ts            NextAuth config (Google + Credentials)
src/lib/googleDrive.ts     Drive upload/download/folder helpers
src/lib/ai.ts              AI transcription / AI editing integration stubs
src/lib/activityLog.ts     Central logger — every mutation writes a log entry

src/app/api/projects            list/create projects (admin creates)
src/app/api/projects/[id]       view/update(assign, status, manual stage)/delete (admin)
src/app/api/projects/[id]/upload         upload/replace a DOCX version
src/app/api/projects/[id]/complete-stage core workflow engine (see below)
src/app/api/users               admin user management
src/app/api/activity            full activity log feed

src/app/(dashboard)/admin/*      Admin dashboard, projects, users, activity log
src/app/(dashboard)/my-tasks     User dashboard ("My Assigned Tasks")
src/app/(dashboard)/projects/[id]/editor   Shared document editor / stage-completion UI
```

## Workflow stages

```
Transkriptuar → Metni → Ajetet → Redaktimi Gjuhësor → Kontroll Teknik → Kompletuar
```

Defined once in `STAGE_ORDER` (`src/lib/workflow.ts`) and rendered everywhere
via `<StageProgress />`.

### What happens when a user completes a stage

`POST /api/projects/:id/complete-stage`:

1. Requires a document version already uploaded for the current stage.
2. Writes a `StageHistory` row (from → to).
3. Advances `Project.currentStage` to the next stage, or marks the project
   `COMPLETED` if it was already at `Kompletuar`.
4. Clears `assignedUserId` so the project shows as unassigned until an admin
   picks the next owner (per spec: only admins assign stages).
5. Writes `ActivityLog` entries: `"User X completed Y stage"` and
   `"Project moved from Y to Z"`.
6. Creates `Notification` rows for every admin.

## Roles & permissions

| Action | Admin | User |
|---|---|---|
| Manage users | ✅ | ❌ |
| Create projects | ✅ | ❌ |
| Assign stages/users | ✅ | ❌ |
| View all projects / all logs | ✅ | ❌ (own projects only) |
| Change status/stage manually | ✅ | ❌ |
| Delete projects | ✅ | ❌ |
| View assigned projects | ✅ | ✅ |
| Edit assigned documents, upload versions, complete stage, add notes | ✅ | ✅ (if assigned) |

Enforced both in `src/middleware.ts` (route-level, `/admin/*` requires
`ADMIN`) and inside every API route (object-level: users can only touch
projects they're assigned to).

## Document versions

Every upload creates a new immutable `DocumentVersion` row (never overwrites);
`Project.currentVersionNumber` and `Project.driveFileId` point at the latest.
Version `label` defaults to the stage that produced it (e.g. "AI
transcription" → v1, "Final" → v5), matching the example in the spec.

## Next steps to go to production

- Wire up a real AI transcription/editing provider in `src/lib/ai.ts`
- Add email/push delivery for `Notification` rows (currently DB-only)
- Add pagination to `/admin/activity` and `/admin/projects` for scale
- Add a rich in-browser DOCX viewer/editor to the editor page (currently
  upload/download-based, per the "DOCX files" requirement)
