# Rexter — 24/7 Cloud Hosting & Discord Bot Package

Exported cleanly from **Discord Bot Studio** with zero embedded secrets.

## 24/7 Cloud Hosting Control Plane
This bundle includes `hosting-agent.js`, a containerized 24/7 supervisor with crash auto-recovery and an authenticated REST API so your Android **Discord Bot Studio** app can start, stop, restart, redeploy, monitor CPU/RAM, and stream logs while your phone is turned off.

## Quick Deploy (Docker / Railway / Render / Fly.io / VPS)
1. Unzip `rexter-discordjs-bundle.zip`.
2. Copy `.env.example` to `.env`, set `DISCORD_BOT_TOKEN`, and set a strong `HOSTING_AGENT_API_SECRET`.
3. Run:
   ```bash
   docker compose up -d --build
   ```
4. Paste your HTTPS endpoint URL and `HOSTING_AGENT_API_SECRET` into **Cloud Hosting → 8-Step Deployment Wizard** inside Discord Bot Studio.