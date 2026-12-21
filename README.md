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
