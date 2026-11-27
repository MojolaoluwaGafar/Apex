# Apex

## Deploying to Render

`render.yaml` is a Render Blueprint: one web service, where the API also serves the built web app, plus a Postgres database.

1. In Render: **New → Blueprint**, then pick this repo. Render creates `apex` and `apex-db`.
2. Optional: set `ANTHROPIC_API_KEY` on the `apex` service to turn on "Get Claude's advice".
3. Every push to the deployed branch (`onboarding` for now) redeploys. Migrations run on start.

Free instances sleep after about 15 minutes idle, so the first request after that takes a while. Free Postgres databases expire after 30 days.
