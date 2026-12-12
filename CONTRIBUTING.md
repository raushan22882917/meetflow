# Contributing

Thanks for helping. This is a short guide.

## Setup
```bash
cp .env.example .env     # fill DATABASE_URL, NEXTAUTH_SECRET, ENCRYPTION_KEY (and GEMINI_API_KEY for voice)
npm install
npx prisma db push
npm run dev              # http://localhost:3000
```
See the [README](README.md) for zero-service quick start and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit.

## Before you open a pull request
```bash
npm test                 # all tests must pass
npx tsc --noEmit -p .    # no type errors
```
- Add or update tests for behaviour you change. Security-sensitive code (anything under `src/lib/gemini`) needs a test for the unhappy path, not only the happy one.
- Keep changes focused. Match the existing style.
- Never commit secrets or `.env`. Run a quick scan of your diff for keys before pushing.
- Update the docs if you change behaviour, configuration or an API.

## Security issues
Do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Licence
By contributing you agree your work is licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE), and that the author may also relicense it commercially.
