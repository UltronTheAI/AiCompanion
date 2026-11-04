# AiCompanion

AiCompanion is a full-stack application that enables users to create, customize, and chat with AI character companions. The project consists of a Node.js Express backend and a Next.js frontend.

## Project Structure

```
AiCompanion/
├── backend/             # Express server backend
│   ├── server.js        # Main server file with API endpoints
│   └── package.json     # Backend dependencies
│
└── ai-companion-nextjs/ # Next.js frontend
    ├── src/             # Source code
    │   ├── app/         # Next.js app router pages
    │   ├── components/  # React components
    │   └── services/    # API service layer
    └── package.json     # Frontend dependencies
```

## Features

- **User Authentication**: Secure user management with Clerk
- **Character Creation**: Create and customize AI companions with personalities, interests, and appearances
- **Conversational AI**: Chat with AI characters that maintain their unique personalities
- **Character Management**: Edit, view, and delete your created characters
- **Conversation History**: Access and manage previous conversations with characters
- **Local Companion Inference**: Ollama-powered fictional adult characters with personality, moods, structured memories, and compact context

## Backend

The backend server is built with Express.js and provides API endpoints for character and conversation management.

### Setup

```bash
cd backend
npm install
```

### Environment Variables

Create a `.env` file in the backend directory with the following variables:

```
PORT=5000
LIORANDB_URI=liorandb://username:password@127.0.0.1:27018/AiCompanion
LIORANDB_DATABASE=AiCompanion
LIORANDB_TRANSPORT=grpc
CLERK_SECRET_KEY=your_clerk_secret_key
```

See [`backend/.env.example`](backend/.env.example) for the complete runtime and
migration configuration. LioranDB credentials are backend-only and must never be
placed in the Next.js environment.

### Running the Backend

```bash
cd backend
node server.js
```

The backend reuses one authenticated LioranDB client per process, creates indexes
for the observed ownership and updated-time queries, exposes `GET /health`, and
closes the client during SIGINT/SIGTERM shutdown. MongoDB is not used by the
runtime server after cutover.

### MongoDB to LioranDB migration

The migration utility is repeatable and conservative: it preserves source data,
converts MongoDB ObjectIds and dates to JSON-compatible values, validates user →
character → conversation relationships, writes bounded NDJSON export batches,
uses deterministic `_id` values plus idempotent upserts, checkpoints progress, and
verifies counts and representative hashes.

Keep both connection variables available until the cutover is verified:

```bash
cd backend
npm run migrate:mongodb:dry-run
npm run migrate:mongodb
```

Useful overrides are `--batch-size=250`, `--collections=users,characters,conversations`,
`--checkpoint=.migration/checkpoint.json`, `--export-dir=.migration/export-run`,
and `--reset-checkpoint`. Run during a maintenance window or with a tested
change-capture/dual-write strategy; offset-based checkpoints do not provide
zero-downtime synchronization. The source MongoDB database is never deleted or
modified. For rollback, stop writes, redeploy the previous MongoDB repository
version using the retained `MONGODB_URI`, and reconcile any LioranDB-only writes
from the export/checkpoint manifest before resuming traffic.

The public LioranDB driver does not provide MongoDB transactions, sessions,
change streams, `bulkWrite`, `replaceOne`, TTL indexes, BSON `ObjectId`, or BSON
`Date` values. Message records remain embedded in conversation documents, as in
the existing application; message mutations use the application message
repository and LioranDB `$push`/`$set` updates.

### Local Ollama companion engine

Install Ollama, start its local service, and pull the primary model (the two
alternatives are optional):

```bash
ollama serve
ollama pull llama3.2:1b
ollama pull qwen2.5:1.5b
ollama pull qwen2.5:0.5b
```

The backend uses `OLLAMA_BASE_URL` (default `http://127.0.0.1:11434`) and the
model/configuration variables in [`backend/.env.example`](backend/.env.example).
`OLLAMA_MODEL` is the primary model; character-level `generation` settings can
override temperature, top-p, repeat penalty, context window, output tokens, and
the response limit. Responses are capped at 500 Unicode characters by default.

Conversation generation is split into Ollama client, personality, emotional
state, context selection, prompt construction, memory retrieval, and response
quality validation, retry handling, and response limit services. Conversations
use Ollama's role-separated `/api/chat` request with a bounded chronological
window of `user` and `assistant` turns; the latest user message is included
exactly once. Short-term context uses an approximate token budget;
long-term memories are structured LioranDB records scoped by `clerkId` and
`characterId`. V1 deliberately uses keyword/importance retrieval and no vector
embeddings. Explicit preferences and “remember that” statements create memory
records. Memories can be listed, deleted, or reset through:

```text
GET    /v1/character/:characterId/memories?clerkId=...
DELETE /v1/character/:characterId/memories/:memoryId
POST   /v1/character/:characterId/memories/reset
```

Existing message clients keep the JSON response contract. To stream Ollama
tokens, send `Accept: text/event-stream` or `?stream=true` to the message or
regenerate endpoint; the server emits `token`, `done`, and `error` events and
persists the final bounded response. Send an `Idempotency-Key` on retried
message requests to prevent duplicate user/assistant records. Empty, truncated,
or near-duplicate drafts receive one corrective retry; invalid responses are
never persisted. Structured generation logs include request ID, model, attempt,
duration, and Ollama token counts when available.

Role ownership is enforced using the signed-in user's stored display name and
the character name. The system prompt assigns generation to the character only,
and a conservative validator rejects user speaker labels, user-authored actions,
and multi-speaker transcripts before SSE tokens or LioranDB writes occur. A
single corrective retry is allowed; a second violation returns an inference
error.

New conversations keep their default sidebar title until the first user message
has been durably saved. A separate, bounded Ollama title request then generates
one concise title in the background. LioranDB conditionally claims the job and
conditionally writes the result, so simultaneous requests cannot create duplicate
jobs and a manual rename always wins. Failed automatic titles remain unchanged;
the retry endpoint can be used when needed.

Run the backend inference tests without contacting Ollama:

```bash
cd backend
npm test
```

### API Endpoints

#### Characters

- `GET /v1/characters/:clerkId` - Get all characters for a user
- `GET /v1/character/:characterId` - Get a specific character by ID
- `POST /v1/characters` - Create a new character
- `PUT /v1/characters/:characterId` - Update a character
- `DELETE /v1/characters/:characterId` - Delete a character

#### Conversations

- `GET /v1/conversations/:clerkId` - Get all conversations for a user
- `GET /v1/conversations/:clerkId/:characterId` - Get conversations with a specific character
- `GET /v1/conversation/:conversationId` - Get a specific conversation
- `POST /v1/conversations` - Create a new conversation
- `PUT /v1/conversation/:conversationId/title` - Update a conversation title
- `POST /v1/conversations/:conversationId/title/regenerate` - Retry or explicitly regenerate an automatic title without overwriting a manual title
- `DELETE /v1/conversation/:conversationId` - Delete a conversation

#### Messages

- `GET /v1/messages/:conversationId` - Get all messages in a conversation
- `POST /v1/messages` - Send a new message

## Frontend

The frontend is built with Next.js and provides a modern, responsive UI for interacting with AI characters.

### Setup

```bash
cd ai-companion-nextjs
npm install
```

### Environment Variables

Create a `.env.local` file in the ai-companion-nextjs directory:

```
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
```

### Running the Frontend

```bash
cd ai-companion-nextjs
npm run dev
```

The application will be available at `http://localhost:3000`.

### Key Pages

- `/` - Home page with app introduction
- `/characters` - List of user-created characters
- `/characters/[characterId]` - View character details
- `/characters/create` - Create a new character
- `/characters/edit/[characterId]` - Edit an existing character
- `/chat/[characterId]` - Chat with a specific character

## Development

### Dependencies

#### Backend Dependencies
- Express.js - Web server framework
- LioranDB - Database for storing users, characters, conversations, and messages
- Ollama - local AI inference for character interactions
- Clerk - Authentication and user management

#### Frontend Dependencies
- Next.js - React framework
- React - UI library
- Clerk/nextjs - Authentication components
- TailwindCSS - Utility-first CSS framework

## Deployment

### Backend Deployment
1. Set up a Node.js environment on your hosting service
2. Configure environment variables
3. Run `npm install` to install dependencies
4. Start the server with `node server.js` or using a process manager like PM2

### Frontend Deployment
1. Build the Next.js application: `npm run build`
2. Deploy the built application to a hosting service that supports Next.js (Vercel, Netlify, etc.)
3. Configure environment variables on your hosting service

## License

This project is licensed under the MIT License - see the LICENSE file for details.
