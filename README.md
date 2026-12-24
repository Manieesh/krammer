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

- Frontend: existing React/Vite login interface.
- Backend: initial Express, MongoDB connection, health route, baseline security middleware.
- Authentication: registration, login, password hashing, email verification, Google OAuth, two-factor authentication, and secure session flows are not implemented yet.

The current backend foundation is not a complete authentication system and is not production-ready.


## IoT device dashboard integration

The authenticated Krammer account dashboard includes the IoT Device Management Dashboard from the companion repository.

- Open `/dashboard` after signing in, then select **Open IoT Device Dashboard**.
- The integrated frontend keeps device inventory in browser local storage. It does not create central/shared device records.
- The companion repository supplies sample UI and SMS command previews only. No production IoT API, database, SMS gateway or hardware acknowledgement service is included.
- Valve OPEN/CLOSE commands are intentionally disabled until a verified backend endpoint, authorization model, audit trail, device acknowledgement and safety checks are implemented.
- Never interpret a command preview, manually selected status or local record as live telemetry or proof of hardware execution.

