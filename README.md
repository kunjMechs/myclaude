# myclaude

Cross-platform mobile application (iOS & Android via React Native / Expo) with a Node.js/TypeScript backend hosted on Oracle Cloud, backed by PostgreSQL (`myClaude`) and integrated with Claude Code CLI via OAuth.

## Repository Structure

- `server/` — Express + TypeScript + PostgreSQL (`pg`) backend wrapping `claude` CLI with SSE streaming, `--resume` session persistence, and file/image/voice uploads.
- `mobile/` — React Native (Expo SDK 58) TypeScript app for iOS and Android.

## Oracle Server Endpoint

- Base URL: `https://137-23-38-12.sslip.io:6060/myclaude`
- Health check: `GET /myclaude/health`
- Service: `systemctl status myclaude` (runs on `127.0.0.1:3001`, proxied via Caddy)
- Database: PostgreSQL database `"myClaude"` (user `myclaude`)

### Add your Claude OAuth Token on the Oracle Server

```bash
ssh root@137.23.38.12
# Edit /opt/myclaude/server/.env and set CLAUDE_CODE_OAUTH_TOKEN=...
systemctl restart myclaude
```

## Running & Installing the Mobile App

```bash
cd mobile
npm install
```

- **iOS (7-day free provisioning via Xcode):**
  ```bash
  npx expo run:ios --device
  ```
- **Android (USB or APK sideload):**
  ```bash
  npx expo run:android --device
  ```
- **Expo Go (quick dev preview):**
  ```bash
  npx expo start
  ```

In the app's **Server Settings** modal, enter:
- **Oracle Server URL:** `https://137-23-38-12.sslip.io:6060/myclaude`
- **API Secret:** value of `API_SECRET` in `/opt/myclaude/server/.env` on the Oracle server.
