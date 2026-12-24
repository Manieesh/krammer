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
- IoT: authenticated device inventory and simulated controller command APIs backed by MongoDB. Device records are scoped to the signed-in user. Command payloads, submitted parameters, simulated responses, status and timestamps are stored in the database.
- IoT simulation boundary: no physical hardware, SMS gateway, live telemetry transport or real hardware acknowledgement is connected. The API labels command results as simulated; never interpret them as proof of hardware execution.

The application still requires environment-specific configuration, integration testing and a production security review before public deployment.


## IoT device dashboard integration

The authenticated Krammer account dashboard includes the IoT Device Management Dashboard.

- Open `/dashboard` after signing in.
- Device inventory is stored in MongoDB and scoped to the authenticated user.
- Add, list, edit, delete and clear-inventory operations use the authenticated `/api/devices` endpoints.
- Valve OPEN/CLOSE actions and controller configuration operations are recorded in the `devicecommands` collection with device ID, user ID, command type, raw command payload, submitted parameters, simulated response, status and timestamps.
- Device command history remains in MongoDB when a device is removed from the active inventory.
- The frontend uses the existing session cookie and CSRF-token flow. Configure `VITE_API_URL` when the frontend and API are deployed on different origins; its default is `http://localhost:5000/api`.
- Simulation boundary: no physical hardware, SMS gateway, live telemetry transport or real hardware acknowledgement is connected. The API labels results as simulated; never interpret them as proof of hardware execution.

