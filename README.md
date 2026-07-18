# 💕 Couple Locator

A real-time web app for couples to share their live location, chat instantly, connect via invite codes, and celebrate their anniversary — built with **Node.js, Express, Socket.io, and Neon PostgreSQL**.

## ✨ Features

- **Register / Login** — secure auth with bcrypt password hashing + JWT
- **Invite code system** — connect with your partner using a unique 6-character code
- **Live location sharing** — real-time map (Leaflet + OpenStreetMap) updated via Socket.io & the browser Geolocation API
- **Real-time chat** — instant messaging with typing indicators, powered by Socket.io
- **Anniversary countdown** — set your special date and see a live countdown
- **Online/offline presence** — see when your partner is online
- **Fully responsive & bubbly UI** — mobile-first, smooth animations, glassmorphism design

## 🧱 Tech Stack

| Layer          | Tech                                  |
|----------------|----------------------------------------|
| Backend        | Node.js, Express                       |
| Real-time      | Socket.io                              |
| Database       | Neon Serverless PostgreSQL             |
| Auth           | JWT + bcryptjs                         |
| Frontend       | Vanilla HTML / CSS / JS                |
| Map            | Leaflet.js + OpenStreetMap tiles       |

## 📁 Project Structure

```
couple-locator/
├── server.js              # App entrypoint
├── package.json
├── .env.example            # Copy to .env and fill in your values
├── db/
│   ├── pool.js              # PostgreSQL connection pool
│   ├── schema.sql            # Database schema
│   └── init.js               # Script to create tables in Neon
├── middleware/
│   └── auth.js               # JWT verification middleware
├── routes/
│   ├── auth.js                # Register / login endpoints
│   └── couple.js              # Connect, location, anniversary, chat history
├── socket/
│   └── index.js                # Real-time location & chat handlers
└── public/
    ├── index.html               # Login / Register page
    ├── dashboard.html            # Main app dashboard
    ├── css/style.css              # All styling & animations
    └── js/
        ├── auth.js                 # Login/register logic
        ├── dashboard.js             # Map, chat, socket, anniversary logic
        └── bubbles.js                # Background bubble animation
```

## 🚀 Getting Started

### 1. Create a free Neon PostgreSQL database

1. Go to [https://console.neon.tech](https://console.neon.tech) and sign up (free tier available).
2. Create a new project.
3. Copy the **connection string** shown in your dashboard (it looks like `postgresql://user:pass@ep-xxxx.aws.neon.tech/neondb?sslmode=require`).

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and paste your Neon connection string into `DATABASE_URL`. Also set a strong random `JWT_SECRET` (you can generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).

### 3. Install dependencies

```bash
npm install
```

### 4. Initialize the database

This runs `db/schema.sql` against your Neon database to create the required tables:

```bash
npm run init-db
```

You should see `✅ Database schema created successfully!`.

### 5. Run the app

```bash
npm start
```

Visit **http://localhost:3000** in your browser. 🎉

For development with auto-restart:
```bash
npm run dev
```

## 🌐 Deployment

This app is ready to deploy to any Node.js host (Render, Railway, Fly.io, Heroku, a VPS, etc.). Steps are the same everywhere:

1. Push this project to a Git repository (GitHub/GitLab).
2. Create a new **Web Service** on your platform of choice, pointing to your repo.
3. Set the **Build Command**: `npm install`
4. Set the **Start Command**: `npm start`
5. Add environment variables in your platform's dashboard:
   - `DATABASE_URL` — your Neon connection string
   - `JWT_SECRET` — your secret key
   - `NODE_ENV=production`
   - `PORT` (most platforms set this automatically)
6. After the first deploy, run the DB init once (via your platform's shell/console, or run `npm run init-db` locally pointed at your Neon DB — Neon is accessible from anywhere since it's serverless).
7. Open your deployed URL — done!

### Notes on Neon + real-time apps
Neon's serverless Postgres works perfectly with this app because all real-time data (location & chat) flows through **Socket.io** in memory between connected clients, while Neon persists messages, locations, and profile data for when users reconnect. No special configuration is needed beyond the `DATABASE_URL`.

### HTTPS & Geolocation
Browsers only allow the Geolocation API on secure origins (`https://` or `localhost`). Any standard deployment platform (Render, Railway, etc.) provides HTTPS automatically, so live location sharing will work out of the box once deployed.

## 🔒 Security Notes

- Passwords are hashed with bcrypt (10 salt rounds) — plaintext passwords are never stored.
- JWT tokens expire after 30 days.
- All `/api/couple/*` routes require a valid JWT.
- Socket.io connections are authenticated via JWT on handshake.
- Change `JWT_SECRET` to a long, random value before deploying to production.

## 🎨 Design

The UI uses a "bubbly" romantic theme — pink/purple gradients, glassmorphism cards, floating background bubbles, heartbeat animations, spring-based transitions, and a fully mobile-first responsive layout.

## 📄 License

MIT — free to use and modify for your own projects.

---

Made with 💕 for couples who want to stay close.
