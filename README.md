# FinTrack – AI-Powered Personal Finance Manager

A full-stack personal finance web application with an integrated **Python AI Engine** for expense analysis, budget prediction, anomaly detection, personalized saving tips, and an AI Financial Assistant.

## Architecture
```text
Frontend (HTML5 · CSS3 · Bootstrap 5 · JS · Chart.js)
        │  REST API + JWT Auth
        ▼
Backend (Node.js · Express.js)  ──►  MongoDB Atlas (Users, Transactions, Budgets, SavingsGoals)
        │
        ▼
AI Engine (ai_engine/analyzer.py — Python 3 ML / Statistical Engine + optional Gemini API)
```

## Features
### Core Full-Stack Features
- User Registration & Login (JWT + bcrypt)
- Income & Expense Management (full CRUD)
- Monthly Budget Planning (overall & category limits)
- Savings Goal Tracker & contributions
- Transaction History (search, filter by type/category/month)
- Interactive Financial Dashboard (Chart.js)
- Monthly Reports (CSV export & printable summary)
- Admin Dashboard (platform stats & user management)

### AI-Powered Features (`ai_engine/analyzer.py` + `/api/ai/*`)
1. **AI Expense Analyzer** – Financial Health Score (0–100), trend slope (linear regression), essential vs discretionary breakdown & recurring expense detection
2. **Smart Budget Prediction** – Weighted Moving Average + trend adjustment for overall and category budgets (with 1-click **Apply Budget**)
3. **AI Financial Assistant** – Grounded Q&A chat over your real MongoDB data (uses Python AI Engine by default; optionally upgrades to **Google Gemini API** when `GEMINI_API_KEY` is set)
4. **Unusual Spending Detection** – Z-score & category-multiplier anomaly detection
5. **Smart Saving Recommendations** – Prioritized personalized tips with monthly savings estimates

## Tech Stack
| Component | Technology |
|-----------|------------|
| Frontend | HTML5, CSS3, JavaScript, Bootstrap 5, Chart.js |
| Backend | Node.js, Express.js (REST API) |
| Database | MongoDB (Mongoose ODM) |
| AI Integration | Python 3 (`ai_engine/analyzer.py`) + optional Gemini API |
| Authentication | JWT + bcryptjs |
| Deployment | Render + MongoDB Atlas |

## Quick Start
```bash
npm install
# Configure MONGODB_URI and JWT_SECRET in .env
npm run seed    # Optional: load demo user & admin data
npm start       # Open http://localhost:5000
```

Test the Python AI Engine standalone:
```bash
python ai_engine/analyzer.py --demo
```

## Demo Accounts (after `npm run seed`)
- **User:** `karthik@fintrack.app` / `password123`
- **Admin:** `admin@fintrack.app` / `password123`
