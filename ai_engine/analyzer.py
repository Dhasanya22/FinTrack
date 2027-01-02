"""
FinTrack AI Engine (Python 3)
----------------------------
Provides statistical & ML-based personal finance intelligence:
1. AI Expense Analyzer      (spending patterns, trend regression, health score)
2. Smart Budget Prediction  (weighted moving average + OLS trend forecasting)
3. Unusual Spending Detector (Z-score & category-multiplier anomaly detection)
4. Smart Saving Suggestions (personalized actionable recommendations)
5. AI Financial Assistant   (context-grounded Q&A over user's real data)

Reads JSON from stdin and writes JSON to stdout.
Can also be tested directly via: python ai_engine/analyzer.py --demo
"""

import json
import math
import sys
from collections import defaultdict
from datetime import datetime, timezone

ESSENTIAL_CATEGORIES = {
    "Housing",
    "Food & Dining",
    "Transport",
    "Utilities",
    "Healthcare",
    "Education",
}


def parse_month_key(date_str):
    try:
        dt = datetime.fromisoformat(str(date_str).replace("Z", "+00:00"))
        return f"{dt.year:04d}-{dt.month:02d}"
    except Exception:
        return datetime.now(timezone.utc).strftime("%Y-%m")


def fmt_currency(amount, currency="INR"):
    symbol = {"INR": "₹", "USD": "$", "EUR": "€", "GBP": "£"}.get(currency, f"{currency} ")
    val = round(float(amount))
    if currency == "INR":
        s = str(abs(val))
        if len(s) > 3:
            last3 = s[-3:]
            rest = s[:-3]
            parts = []
            while len(rest) > 2:
                parts.append(rest[-2:])
                rest = rest[:-2]
            if rest:
                parts.append(rest)
            s = ",".join(reversed(parts)) + "," + last3
        return f"-{symbol}{s}" if val < 0 else f"{symbol}{s}"
    return f"-{symbol}{abs(val):,}" if val < 0 else f"{symbol}{val:,}"


def linear_regression_slope(values):
    """Ordinary least squares slope for evenly spaced monthly values."""
    n = len(values)
    if n < 2:
        return 0.0
    x_mean = (n - 1) / 2.0
    y_mean = sum(values) / n
    num = sum((i - x_mean) * (v - y_mean) for i, v in enumerate(values))
    den = sum((i - x_mean) ** 2 for i in range(n))
    return num / den if den != 0 else 0.0


def weighted_moving_average(values):
    """More recent months carry higher weight."""
    if not values:
        return 0.0
    weights = [i + 1 for i in range(len(values))]
    return sum(v * w for v, w in zip(values, weights)) / sum(weights)


def analyze_finances(payload):
    transactions = payload.get("transactions", [])
    budgets = payload.get("budgets", [])
    goals = payload.get("savingsGoals", [])
    selected_month = payload.get("month") or datetime.now(timezone.utc).strftime("%Y-%m")
    currency = payload.get("currency", "INR")

    # Group transactions by month and type
    monthly_income = defaultdict(float)
    monthly_expense = defaultdict(float)
    monthly_cat_expense = defaultdict(lambda: defaultdict(float))
    current_expenses = []
    all_expenses = []
    category_amounts = defaultdict(list)
    title_months = defaultdict(set)
    title_amounts = defaultdict(list)

    for tx in transactions:
        amount = float(tx.get("amount", 0) or 0)
        if amount <= 0:
            continue
        t_type = tx.get("type", "expense")
        category = str(tx.get("category", "Other") or "Other").strip()
        title = str(tx.get("title", "") or "").strip()
        mkey = parse_month_key(tx.get("date", ""))

        if t_type == "income":
            monthly_income[mkey] += amount
        else:
            monthly_expense[mkey] += amount
            monthly_cat_expense[mkey][category] += amount
            all_expenses.append(tx)
            category_amounts[category].append(amount)
            norm_title = title.lower()
            if norm_title:
                title_months[norm_title].add(mkey)
                title_amounts[norm_title].append(amount)
            if mkey == selected_month:
                current_expenses.append(tx)

    months_sorted = sorted(set(monthly_income.keys()) | set(monthly_expense.keys()))
    if selected_month not in months_sorted:
        months_sorted.append(selected_month)
        months_sorted.sort()

    # Use up to last 6 months ending at selected_month for forecasting
    eligible_months = [m for m in months_sorted if m <= selected_month][-6:]
    inc_series = [monthly_income[m] for m in eligible_months]
    exp_series = [monthly_expense[m] for m in eligible_months]

    cur_income = monthly_income[selected_month]
    cur_expense = monthly_expense[selected_month]
    cur_savings = cur_income - cur_expense
    savings_rate = round((cur_savings / cur_income) * 100, 1) if cur_income > 0 else 0.0

    # 1. AI Expense Analyzer
    cur_cat_totals = dict(monthly_cat_expense[selected_month])
    top_categories = sorted(cur_cat_totals.items(), key=lambda x: x[1], reverse=True)

    essential_spend = sum(v for k, v in cur_cat_totals.items() if k in ESSENTIAL_CATEGORIES)
    discretionary_spend = max(cur_expense - essential_spend, 0.0)
    essential_pct = round((essential_spend / cur_expense) * 100, 1) if cur_expense > 0 else 0.0
    discretionary_pct = round(100 - essential_pct, 1) if cur_expense > 0 else 0.0

    exp_slope = linear_regression_slope(exp_series)
    trend_direction = "rising" if exp_slope > 500 else ("falling" if exp_slope < -500 else "stable")

    # Recurring expenses (same title across 2+ distinct months)
    recurring = []
    for norm_title, mset in title_months.items():
        if len(mset) >= 2:
            avg_amt = sum(title_amounts[norm_title]) / len(title_amounts[norm_title])
            recurring.append({
                "title": norm_title.title(),
                "monthsSeen": len(mset),
                "averageAmount": round(avg_amt, 2),
            })
    recurring.sort(key=lambda r: r["averageAmount"], reverse=True)

    # Overall budget lookup
    overall_budget = next(
        (float(b.get("limit", 0)) for b in budgets if b.get("category") == "Overall" and b.get("month") == selected_month),
        0.0,
    )
    budget_map = {
        b.get("category"): float(b.get("limit", 0))
        for b in budgets
        if b.get("month") == selected_month
    }

    # Composite Financial Health Score (0 - 100)
    score = 50
    if cur_income > 0:
        if savings_rate >= 30:
            score += 25
        elif savings_rate >= 20:
            score += 18
        elif savings_rate >= 10:
            score += 10
        elif savings_rate < 0:
            score -= 22
    if overall_budget > 0:
        ratio = cur_expense / overall_budget
        if ratio <= 0.85:
            score += 15
        elif ratio <= 1.0:
            score += 8
        else:
            score -= 15
    if trend_direction == "falling":
        score += 10
    elif trend_direction == "rising":
        score -= 8
    if goals:
        score += 5
    health_score = max(10, min(100, int(round(score))))
    health_label = (
        "Excellent" if health_score >= 80 else
        "Healthy" if health_score >= 65 else
        "Needs Attention" if health_score >= 45 else
        "At Risk"
    )

    expense_analyzer = {
        "month": selected_month,
        "healthScore": health_score,
        "healthLabel": health_label,
        "monthlyIncome": round(cur_income, 2),
        "monthlyExpense": round(cur_expense, 2),
        "monthlySavings": round(cur_savings, 2),
        "savingsRate": savings_rate,
        "trendDirection": trend_direction,
        "monthlyTrendSlope": round(exp_slope, 2),
        "essentialSpend": round(essential_spend, 2),
        "discretionarySpend": round(discretionary_spend, 2),
        "essentialPercent": essential_pct,
        "discretionaryPercent": discretionary_pct,
        "topCategories": [
            {
                "category": k,
                "amount": round(v, 2),
                "share": round((v / cur_expense) * 100, 1) if cur_expense > 0 else 0,
            }
            for k, v in top_categories[:5]
        ],
        "recurringExpenses": recurring[:5],
    }

    # 2. Smart Budget Prediction (WMA + bounded OLS trend slope)
    non_zero_exp = [v for v in exp_series if v > 0]
    if non_zero_exp:
        base_forecast = weighted_moving_average(non_zero_exp)
        trend_adj = max(min(exp_slope * 0.35, base_forecast * 0.15), -base_forecast * 0.15)
        predicted_overall = max(round((base_forecast + trend_adj) * 1.05, -2), 0.0)
        confidence = "High" if len(non_zero_exp) >= 4 else ("Medium" if len(non_zero_exp) >= 2 else "Low")
    else:
        predicted_overall = 0.0
        confidence = "Low"

    all_cats = sorted({c for m in eligible_months for c in monthly_cat_expense[m].keys()})
    category_predictions = []
    for cat in all_cats:
        series = [monthly_cat_expense[m][cat] for m in eligible_months if monthly_cat_expense[m][cat] > 0]
        if not series:
            continue
        wma = weighted_moving_average(series)
        suggested = round(wma * 1.08, -1) if wma >= 100 else round(wma * 1.08, 2)
        category_predictions.append({
            "category": cat,
            "averageMonthly": round(sum(series) / len(series), 2),
            "predictedNextMonth": round(suggested, 2),
            "currentBudget": round(budget_map.get(cat, 0.0), 2),
            "monthsAnalyzed": len(series),
        })
    category_predictions.sort(key=lambda c: c["predictedNextMonth"], reverse=True)

    budget_prediction = {
        "predictedOverallBudget": round(predicted_overall, 2),
        "currentOverallBudget": round(overall_budget, 2),
        "confidence": confidence,
        "monthsAnalyzed": len(non_zero_exp),
        "method": "Weighted Moving Average + Linear Trend Adjustment",
        "categories": category_predictions[:6],
    }

    # 3. Unusual Spending Detection (Z-score & category multiplier)
    anomalies = []
    overall_vals = [float(t.get("amount", 0)) for t in all_expenses]
    global_mean = (sum(overall_vals) / len(overall_vals)) if overall_vals else 0.0
    sorted_vals = sorted(overall_vals)
    mid = len(sorted_vals) // 2
    global_median = (
        sorted_vals[mid]
        if len(sorted_vals) % 2 == 1
        else (sorted_vals[mid - 1] + sorted_vals[mid]) / 2.0
    ) if sorted_vals else 0.0
    global_var = (sum((v - global_mean) ** 2 for v in overall_vals) / len(overall_vals)) if len(overall_vals) > 1 else 0.0
    global_std = math.sqrt(global_var)

    for tx in all_expenses:
        amt = float(tx.get("amount", 0))
        cat = str(tx.get("category", "Other"))
        norm_title = str(tx.get("title", "") or "").strip().lower()
        is_recurring = len(title_months.get(norm_title, set())) >= 2
        cat_vals = category_amounts[cat]
        cat_mean = sum(cat_vals) / len(cat_vals) if cat_vals else 0.0
        cat_std = math.sqrt(sum((v - cat_mean) ** 2 for v in cat_vals) / len(cat_vals)) if len(cat_vals) > 1 else 0.0

        z_global = (amt - global_mean) / global_std if global_std > 0 else 0.0
        z_cat = (amt - cat_mean) / cat_std if cat_std > 0 else 0.0

        is_anomaly = False
        reason = ""
        severity = "medium"

        if len(cat_vals) >= 3 and amt > cat_mean * 1.9 and z_cat >= 1.3:
            is_anomaly = True
            severity = "high" if amt > cat_mean * 2.6 else "medium"
            reason = f"{round(amt / cat_mean, 1)}x higher than your usual {cat} spend ({fmt_currency(cat_mean, currency)} avg)."
        elif (
            not is_recurring
            and len(overall_vals) >= 5
            and global_median > 0
            and amt >= global_median * 3.0
            and z_global >= 1.5
            and amt >= 1000
        ):
            is_anomaly = True
            severity = "high" if amt >= global_median * 4.0 or z_global >= 2.2 else "medium"
            reason = f"{round(amt / global_median, 1)}x your median expense ({fmt_currency(global_median, currency)}) and not a recurring bill."
        elif len(overall_vals) >= 5 and z_global >= 1.85 and amt >= 1000:
            is_anomaly = True
            severity = "high" if z_global >= 2.5 else "medium"
            reason = f"Statistical outlier (Z-score {round(z_global, 2)}) vs your typical transaction ({fmt_currency(global_mean, currency)} avg)."

        if is_anomaly:
            anomalies.append({
                "id": str(tx.get("_id", "")),
                "title": tx.get("title", "Expense"),
                "category": cat,
                "amount": round(amt, 2),
                "date": tx.get("date", ""),
                "severity": severity,
                "zScore": round(max(z_global, z_cat), 2),
                "reason": reason,
            })

    anomalies.sort(key=lambda a: (0 if a["severity"] == "high" else 1, -a["amount"]))

    # 4. Smart Saving Recommendations
    recommendations = []
    if cur_income > 0 and savings_rate < 20:
        gap = max((cur_income * 0.20) - cur_savings, 0)
        recommendations.append({
            "priority": "high",
            "title": "Aim for the 50/30/20 Savings Rule",
            "detail": f"Your savings rate is {savings_rate}%. Saving an extra {fmt_currency(gap, currency)} this month gets you to the healthy 20% benchmark.",
            "potentialMonthlySaving": round(gap, 2),
        })
    elif cur_income > 0 and savings_rate >= 30:
        recommendations.append({
            "priority": "low",
            "title": "Strong Savings Momentum!",
            "detail": f"You're saving {savings_rate}% of your income this month. Consider channeling surplus cash into your top savings goal or an SIP/emergency fund.",
            "potentialMonthlySaving": 0,
        })

    if discretionary_pct > 35 and discretionary_spend > 0:
        trim = discretionary_spend * 0.2
        recommendations.append({
            "priority": "medium",
            "title": "Trim Discretionary Spending by 20%",
            "detail": f"Non-essential expenses make up {discretionary_pct}% ({fmt_currency(discretionary_spend, currency)}). A modest 20% cut frees up {fmt_currency(trim, currency)}/month.",
            "potentialMonthlySaving": round(trim, 2),
        })

    for cat, spent in top_categories:
        cap = budget_map.get(cat, 0)
        if cap > 0 and spent > cap:
            over = spent - cap
            recommendations.append({
                "priority": "high",
                "title": f"{cat} Budget Exceeded",
                "detail": f"You spent {fmt_currency(spent, currency)} vs your {fmt_currency(cap, currency)} limit ({fmt_currency(over, currency)} over). Pause optional spends in {cat} for the rest of the month.",
                "potentialMonthlySaving": round(over, 2),
            })

    if overall_budget == 0 and predicted_overall > 0:
        recommendations.append({
            "priority": "medium",
            "title": "Set an Overall Monthly Budget",
            "detail": f"Based on past spending, setting a monthly cap around {fmt_currency(predicted_overall, currency)} will help keep expenses predictable.",
            "potentialMonthlySaving": round(predicted_overall * 0.08, 2),
        })

    if top_categories and cur_expense > 0:
        top_cat, top_amt = top_categories[0]
        share = round((top_amt / cur_expense) * 100, 1)
        if share >= 45:
            recommendations.append({
                "priority": "medium",
                "title": f"High Concentration in {top_cat}",
                "detail": f"{top_cat} accounts for {share}% ({fmt_currency(top_amt, currency)}) of your spending this month. Check if fixed costs or subscriptions can be optimized.",
                "potentialMonthlySaving": round(top_amt * 0.1, 2),
            })

    if goals:
        pending_goals = [g for g in goals if float(g.get("currentAmount", 0)) < float(g.get("targetAmount", 0))]
        if pending_goals:
            g = pending_goals[0]
            remaining = float(g.get("targetAmount", 0)) - float(g.get("currentAmount", 0))
            monthly_suggest = round(remaining / 6, -1) if remaining > 60 else remaining
            recommendations.append({
                "priority": "low",
                "title": f"Boost '{g.get('title', 'Savings Goal')}'",
                "detail": f"You're {fmt_currency(remaining, currency)} away from your target. Setting aside ~{fmt_currency(monthly_suggest, currency)}/month completes it in 6 months.",
                "potentialMonthlySaving": round(monthly_suggest, 2),
            })

    if not recommendations:
        recommendations.append({
            "priority": "low",
            "title": "Keep Logging Regularly",
            "detail": "Add more income and expense entries across months to unlock sharper AI trend predictions and saving recommendations.",
            "potentialMonthlySaving": 0,
        })

    return {
        "engine": "python-ai-v1",
        "month": selected_month,
        "currency": currency,
        "expenseAnalyzer": expense_analyzer,
        "budgetPrediction": budget_prediction,
        "unusualSpending": {
            "count": len(anomalies),
            "items": anomalies[:6],
        },
        "savingRecommendations": recommendations[:6],
    }


def answer_question(payload):
    question = str(payload.get("question", "")).strip()
    q = question.lower()
    insights = analyze_finances(payload)
    currency = insights["currency"]
    ea = insights["expenseAnalyzer"]
    bp = insights["budgetPrediction"]
    us = insights["unusualSpending"]
    recs = insights["savingRecommendations"]

    top_cats = ea["topCategories"]
    if any(k in q for k in ["unusual", "anomaly", "anomalies", "spike", "weird", "high expense", "unexpected"]):
        if not us["items"]:
            reply = "Great news! I scanned your expense history using Z-score & category anomaly detection and found no unusual spending spikes."
        else:
            lines = [f"- **{a['title']}** ({a['category']}): {fmt_currency(a['amount'], currency)} — {a['reason']}" for a in us["items"][:3]]
            reply = f"I detected **{us['count']} unusual expense(s)** in your history:\n" + "\n".join(lines)
    elif any(k in q for k in ["budget", "predict", "forecast", "next month", "limit"]):
        if bp["predictedOverallBudget"] <= 0:
            reply = "I need a few expense entries first to predict your next month's budget. Try adding your monthly expenses!"
        else:
            cat_lines = [
                f"- **{c['category']}**: {fmt_currency(c['predictedNextMonth'], currency)}/mo"
                for c in bp["categories"][:4]
            ]
            reply = (
                f"Based on {bp['monthsAnalyzed']} month(s) of data ({bp['confidence']} confidence), "
                f"your predicted **next month overall budget** is **{fmt_currency(bp['predictedOverallBudget'], currency)}**.\n\n"
                "Suggested category caps:\n" + "\n".join(cat_lines)
            )
    elif any(k in q for k in ["save", "saving", "recommend", "tip", "advice", "reduce", "cut"]):
        tip_lines = [f"- **{r['title']}**: {r['detail']}" for r in recs[:3]]
        reply = (
            f"Your current savings rate for **{ea['month']}** is **{ea['savingsRate']}%** "
            f"({fmt_currency(ea['monthlySavings'], currency)} net).\n\n"
            "Top personalized saving recommendations:\n" + "\n".join(tip_lines)
        )
    elif any(k in q for k in ["most", "top", "where", "category", "categories", "spend", "expense"]):
        if not top_cats:
            reply = f"You haven't recorded any expenses for **{ea['month']}** yet."
        else:
            lines = [f"- **{c['category']}**: {fmt_currency(c['amount'], currency)} ({c['share']}%)" for c in top_cats[:4]]
            reply = (
                f"In **{ea['month']}**, you spent **{fmt_currency(ea['monthlyExpense'], currency)}** total "
                f"({ea['essentialPercent']}% essential, {ea['discretionaryPercent']}% discretionary).\n\n"
                "Top spending categories:\n" + "\n".join(lines)
            )
    elif any(k in q for k in ["score", "health", "summary", "overview", "how am i", "status", "balance"]):
        reply = (
            f"Your **Financial Health Score** for **{ea['month']}** is **{ea['healthScore']}/100 ({ea['healthLabel']})**.\n"
            f"- Income: **{fmt_currency(ea['monthlyIncome'], currency)}**\n"
            f"- Expenses: **{fmt_currency(ea['monthlyExpense'], currency)}** (trend: {ea['trendDirection']})\n"
            f"- Net Savings: **{fmt_currency(ea['monthlySavings'], currency)}** ({ea['savingsRate']}% rate)\n"
            f"- Unusual transactions flagged: **{us['count']}**"
        )
    elif any(k in q for k in ["recurring", "subscription", "repeat", "monthly bill"]):
        rec_items = ea["recurringExpenses"]
        if not rec_items:
            reply = "No recurring expenses detected yet (items appearing across 2 or more distinct months are flagged automatically)."
        else:
            lines = [f"- **{r['title']}**: ~{fmt_currency(r['averageAmount'], currency)}/mo (seen {r['monthsSeen']} months)" for r in rec_items]
            reply = "Here are the **recurring expenses** I spotted:\n" + "\n".join(lines)
    else:
        reply = (
            f"Here's a quick snapshot for **{ea['month']}**: Income {fmt_currency(ea['monthlyIncome'], currency)}, "
            f"Expenses {fmt_currency(ea['monthlyExpense'], currency)}, Net Savings {fmt_currency(ea['monthlySavings'], currency)} "
            f"({ea['savingsRate']}%), Health Score **{ea['healthScore']}/100**.\n\n"
            "Try asking me:\n"
            "- *Where did I spend the most?*\n"
            "- *Predict my budget for next month*\n"
            "- *Show unusual expenses*\n"
            "- *Give me saving tips*"
        )

    return {
        "answer": reply,
        "source": "python-ai-engine",
        "month": insights["month"],
        "suggestions": [
            "Where did I spend the most?",
            "Predict my budget for next month",
            "Show unusual expenses",
            "Give me saving tips",
        ],
    }


def main():
    if "--demo" in sys.argv:
        demo_payload = {
            "month": "2026-12",
            "currency": "INR",
            "transactions": [
                {"_id": "1", "type": "income", "title": "Salary", "category": "Salary", "amount": 58000, "date": "2026-12-01"},
                {"_id": "2", "type": "expense", "title": "Apartment Rent", "category": "Housing", "amount": 14000, "date": "2026-12-03"},
                {"_id": "3", "type": "expense", "title": "Groceries", "category": "Food & Dining", "amount": 4200, "date": "2026-12-05"},
                {"_id": "4", "type": "expense", "title": "Laptop Repair", "category": "Shopping", "amount": 18500, "date": "2026-12-10"},
                {"_id": "5", "type": "expense", "title": "Apartment Rent", "category": "Housing", "amount": 14000, "date": "2026-11-03"},
                {"_id": "6", "type": "expense", "title": "Groceries", "category": "Food & Dining", "amount": 3900, "date": "2026-11-07"},
                {"_id": "7", "type": "expense", "title": "Groceries", "category": "Food & Dining", "amount": 3500, "date": "2026-10-06"},
                {"_id": "8", "type": "expense", "title": "Dining", "category": "Food & Dining", "amount": 1200, "date": "2026-10-14"},
                {"_id": "9", "type": "expense", "title": "Utilities", "category": "Utilities", "amount": 1800, "date": "2026-10-18"},
            ],
            "budgets": [{"month": "2026-12", "category": "Overall", "limit": 35000}],
            "savingsGoals": [{"title": "Emergency Fund", "targetAmount": 150000, "currentAmount": 82000}],
        }
        print(json.dumps(analyze_finances(demo_payload), indent=2))
        return

    raw = sys.stdin.read()
    payload = json.loads(raw) if raw.strip() else {}
    mode = payload.get("mode", "insights")
    result = answer_question(payload) if mode == "assistant" else analyze_finances(payload)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
