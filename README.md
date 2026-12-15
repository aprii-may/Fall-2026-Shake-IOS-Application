# Shake

- `frontend/` – Expo (React Native) app, talks to Supabase (auth) and the backend API
- `backend/` – Node.js + Express API, uses Supabase with the service role key
- `supabase/migrations/` – SQL migrations (use the Supabase CLI: `supabase init` / `supabase db push`)
- `frontend/modules/` – future local native (Swift) Expo module

## Setup
```
cd backend
npm install
cp .env.example .env   # fill in Supabase values
npm run dev 

cd frontend
npm install
cp .env.example .env  # fill in Supabase values
npm start
```

## Credits

This repository is independent of the [original repository](https://github.com/kwalia12/Shake) which includes my contributions.

Developer Team: Krish Walia, Aaniv Chauhan, Jonathan Li, April Pan

Design & Marketing Team: Patrick Wu, Ian Dang, Eva Kim, Vedika Baldua, Alex Meader
