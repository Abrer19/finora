# Finora setup guide

## Prerequisites

Install a current version of Node.js. It includes npm, which installs and runs the project's packages.

## Install dependencies

From the repository root, run:

```powershell
cd frontend
npm install
cd ..\backend
npm install
```

## Configure the backend

Create your local environment file from the provided example:

```powershell
cd backend
Copy-Item .env.example .env
```

The defaults use port `5000` for the API and allow requests from the frontend at `http://localhost:5173`.

## Run the projects

Open two terminals at the repository root.

In the first terminal:

```powershell
cd backend
npm run dev
```

In the second terminal:

```powershell
cd frontend
npm run dev
```

Visit `http://localhost:5173` for the frontend. Check the API at `http://localhost:5000/api/health`.

## Production builds

Run `npm run build` inside each project. Start the compiled backend with `npm start` from the `backend` folder. Use `npm run preview` in `frontend` to preview its production build locally.
