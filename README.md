# Krammer

Krammer is an authentication-focused web application with a React frontend and an Express/MongoDB backend.

## Repository structure

```text
krammer/
├── frontend/       # React + Vite application
│   ├── public/
│   ├── src/
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/        # Express API and MongoDB connection
│   ├── config/
│   ├── middleware/
│   ├── routes/
│   ├── app.js
│   ├── server.js
│   └── package.json
└── README.md
```

## Frontend setup

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server normally runs at http://localhost:5173.

## Backend setup

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Set your local MongoDB Atlas connection string in `backend/.env`. Keep real credentials out of Git and never paste them into chat.

Start the API:

```powershell
npm run dev
```

The API health endpoint is http://localhost:5000/api/health.

## Current implementation status

- Frontend: React/Vite application with login, registration, email verification, password reset, authenticated account dashboard and integrated IoT dashboard UI.
- Backend: Express API, MongoDB persistence, password hashing, email verification, Google OAuth, secure sessions, CSRF protection, rate limiting and security middleware.
- Authentication methods: email/password and Google Sign-In. Phone-number OTP authentication is not part of Krammer.
- IoT: embedded device inventory and controller configuration interface. Live telemetry, central device persistence, SMS transport and hardware command/acknowledgement APIs are not included and must be connected separately before production operation.

The application still requires environment-specific configuration, integration testing and a production security review before public deployment.


## IoT device dashboard integration

The authenticated Krammer account dashboard includes the IoT Device Management Dashboard from the companion repository.

- Open `/dashboard` after signing in, then select **Open IoT Device Dashboard**.
- The integrated frontend keeps device inventory in browser local storage. It does not create central/shared device records.
- The companion repository supplies sample UI and SMS command previews only. No production IoT API, database, SMS gateway or hardware acknowledgement service is included.
- Valve OPEN/CLOSE commands are intentionally disabled until a verified backend endpoint, authorization model, audit trail, device acknowledgement and safety checks are implemented.
- Never interpret a command preview, manually selected status or local record as live telemetry or proof of hardware execution.

