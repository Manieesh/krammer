# Krammer

Krammer is a responsive authentication-platform project. The repository contains a React + Vite frontend and the initial Express/MongoDB backend foundation.

## Project structure

```text
Krammer/
├── backend/
│   ├── config/
│   ├── middleware/
│   ├── routes/
│   ├── .env.example
│   ├── .gitignore
│   ├── app.js
│   ├── package.json
│   └── server.js
├── public/
├── src/
├── package.json
└── README.md
```

## Requirements

- Node.js LTS
- npm
- MongoDB Atlas account and database user

## Run the frontend

From the repository root:

```bash
npm install
npm run dev
```

Vite normally serves the frontend at http://localhost:5173.

## Configure and run the backend

Open a second terminal:

```bash
cd backend
npm install
```

Copy the example environment file.

PowerShell:
```powershell
Copy-Item .env.example .env
```

macOS/Linux:
```bash
cp .env.example .env
```

Edit `backend/.env` and set your MongoDB Atlas connection string in `MONGODB_URI`. Keep `FRONTEND_URL=http://localhost:5173` for local development and `PORT=5000`.

Start the API:

```bash
npm run dev
```

Health endpoint: http://localhost:5000/api/health

A successful response reports `"success": true` and `"database": "connected"`.

## Current implementation status

- [x] React login interface
- [x] Express API foundation
- [x] MongoDB connection module
- [x] Health-check endpoint
- [x] Baseline Helmet, CORS, request-size limit and API rate limiting
- [x] Environment example and secret-file ignore rules
- [ ] User registration and login
- [ ] Password hashing and email verification
- [ ] Google OAuth
- [ ] TOTP two-factor authentication and recovery codes
- [ ] Secure session and CSRF implementation
- [ ] Production deployment and security testing

## Security notes

Never commit `.env`, database credentials, OAuth client secrets, private keys, or real user data. The committed `.env.example` contains placeholders only.

The backend currently provides infrastructure, not a complete authentication system. Do not expose it as production-ready until authentication, session/CSRF controls, provider configuration, HTTPS, and security testing are completed.
