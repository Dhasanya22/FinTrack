# FinTrack – Personal Finance Manager

A full-stack personal finance web application where users can manage **income, expenses, monthly budgets, savings goals, transaction history, category analysis, and monthly reports** from one platform — plus an **Admin Dashboard**.

## Tech Stack
- **Frontend:** HTML5, CSS3, Bootstrap 5, Vanilla JavaScript, Chart.js
- **Backend:** Node.js + Express.js (REST API)
- **Database:** MongoDB (Mongoose ODM)
- **Authentication:** JWT + bcryptjs (Role-based: `user` / `admin`)

## Folder Structure
```text
FinTrack/
├── server/
│   ├── server.js               # Express entry point & static file server
│   ├── seed.js                 # Sample demo users, transactions, budgets & goals
│   ├── config/db.js            # MongoDB connection helper
│   ├── middleware/auth.js      # JWT verification & admin role guard
│   ├── models/                 # Mongoose schemas (User, Transaction, Budget, SavingsGoal)
│   └── routes/                 # REST API routes (auth, transactions, budgets, savings, admin)
└── public/
    ├── index.html              # Home page (Navbar, Hero, CTA, Features, Preview, Footer)
    ├── login.html              # Login page
    ├── register.html           # Registration page
    ├── dashboard.html          # User Financial Dashboard
    ├── admin.html              # Admin Dashboard
    ├── css/style.css           # Custom Finance SaaS styling
    └── js/                     # api.js, home.js, auth.js, dashboard.js, admin.js
```

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure MongoDB**
   Update `.env` with either:
   - Local MongoDB: `MONGODB_URI=mongodb://127.0.0.1:27017/fintrack`
   - MongoDB Atlas: `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/fintrack`

3. **Seed demo data (optional, once MongoDB is running)**
   ```bash
   npm run seed
   ```
   Demo accounts created by `seed.js`:
   - **User:** `karthik@fintrack.app` / `password123`
   - **Admin:** `admin@fintrack.app` / `password123`

4. **Start the server**
   ```bash
   npm start
   ```
   Then open **http://localhost:5000** in your browser.

> Note: Even before MongoDB is connected, the server starts cleanly so you can view the Home page and interactive Dashboard Preview. Connect MongoDB to unlock Login, Registration, CRUD, and Admin API features.

## Main REST API Endpoints
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Check API & MongoDB connection status |
| `POST` | `/api/auth/register` | Register a new user account |
| `POST` | `/api/auth/login` | Log in and receive a JWT token |
| `GET` | `/api/auth/me` | Fetch current logged-in user |
| `GET` | `/api/transactions/summary?month=YYYY-MM` | Aggregated KPIs, 6-month trend & categories |
| `GET` | `/api/transactions` | Filterable transaction history |
| `POST` | `/api/transactions` | Add income or expense |
| `PUT` | `/api/transactions/:id` | Update transaction |
| `DELETE` | `/api/transactions/:id` | Delete transaction |
| `GET / POST / DELETE` | `/api/budgets` | Monthly overall & category budgets |
| `GET / POST / PATCH / DELETE` | `/api/savings` | Savings goals & contributions |
| `GET / PATCH / DELETE` | `/api/admin/*` | Admin platform stats & user management |
