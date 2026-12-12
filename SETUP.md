# Set up Video Learn on your computer

For a person, or for a coding agent (Claude Code, Codex) the person asked to set it up.
Agents: do the steps in order, tell the person what each one did, and stop at step 3.

## 1. Check the tools

Needs `git`, Python 3.12 or newer, and Node 20 or newer:

```bash
git --version && python3 --version && node --version
```

If one is missing or too old, tell the person how to install it for their system and wait.
Don't use `sudo`.

## 2. Install

From the folder this file is in (clone https://github.com/bamboo-fx/video-learn first if needed):

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
(cd web && npm ci && npm run build)
[ -f .env ] || cp .env.example .env
```

## 3. Keys (the person does this)

Open `.env` for the person (`open .env` on a Mac, `xdg-open .env` on Linux, `notepad .env`
on Windows) and ask them to paste:

- `ANTHROPIC_API_KEY`: Claude writes the lessons. https://platform.claude.com/keys/api-keys
  (API credits start at $5; a Claude Pro plan doesn't include them).
- `ELEVENLABS_API_KEY`: voices the lessons (optional; without it they play with captions).
  https://elevenlabs.io/app/developers/api-keys (the free plan works).

Agents: never ask for a key in the chat, and never print `.env`. Wait until they say done.

## 4. Check the keys

Both calls are free:

```bash
set -a; . ./.env; set +a
curl -s -o /dev/null -w "Anthropic: %{http_code}\n" https://api.anthropic.com/v1/models \
  -H "x-api-key: $ANTHROPIC_API_KEY" -H "anthropic-version: 2023-06-01"
curl -s -o /dev/null -w "ElevenLabs: %{http_code}\n" https://api.elevenlabs.io/v1/voices \
  -H "xi-api-key: $ELEVENLABS_API_KEY"
```

200 means the key works. 401 means it was copied wrong: ask the person to paste it again.

## 5. Start

```bash
cd backend && ../.venv/bin/uvicorn app.main:app --port 8000 --env-file ../.env
```

Open http://localhost:8000, paste a GitHub repository, ask a question. To start it again
later, run the same command from the Video Learn folder.
