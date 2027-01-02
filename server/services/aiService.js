const path = require('path');
const { spawn } = require('child_process');

const PYTHON_SCRIPT = path.join(__dirname, '..', '..', 'ai_engine', 'analyzer.py');
const ESSENTIAL_CATEGORIES = new Set([
  'Housing',
  'Food & Dining',
  'Transport',
  'Utilities',
  'Healthcare',
  'Education'
]);

const runPythonScript = (cmd, payload, timeoutMs = 7000) =>
  new Promise((resolve, reject) => {
    const proc = spawn(cmd, [PYTHON_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill();
        reject(new Error('Python AI engine timed out'));
      }
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        return reject(new Error(stderr || `Python exited with code ${code}`));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (err) {
        reject(new Error('Invalid JSON from Python AI engine'));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });

const invokePythonAI = async (payload) => {
  const candidates = process.platform === 'win32' ? ['python', 'python3', 'py'] : ['python3', 'python'];
  let lastError;
  for (const cmd of candidates) {
    try {
      return await runPythonScript(cmd, payload);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Python interpreter unavailable');
};

// Pure-JS mirror fallback so Render Node-only deployments never fail
const formatMoneySimple = (val, currency = 'INR') => {
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(Number(val) || 0);
};

const fallbackInsights = (payload) => {
  const { transactions = [], budgets = [], savingsGoals = [], currency = 'INR' } = payload;
  const month = payload.month || new Date().toISOString().slice(0, 7);

  const byMonthInc = {};
  const byMonthExp = {};
  const byMonthCat = {};
  const allExpenses = [];
  const catAmounts = {};

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;
    const mk = new Date(tx.date).toISOString().slice(0, 7);
    if (tx.type === 'income') {
      byMonthInc[mk] = (byMonthInc[mk] || 0) + amt;
    } else {
      byMonthExp[mk] = (byMonthExp[mk] || 0) + amt;
      byMonthCat[mk] = byMonthCat[mk] || {};
      byMonthCat[mk][tx.category] = (byMonthCat[mk][tx.category] || 0) + amt;
      allExpenses.push(tx);
      catAmounts[tx.category] = catAmounts[tx.category] || [];
      catAmounts[tx.category].push(amt);
    }
  }

  const curIncome = byMonthInc[month] || 0;
  const curExpense = byMonthExp[month] || 0;
  const curSavings = curIncome - curExpense;
  const savingsRate = curIncome > 0 ? Math.round((curSavings / curIncome) * 1000) / 10 : 0;
  const curCats = byMonthCat[month] || {};
  const topCategories = Object.entries(curCats).sort((a, b) => b[1] - a[1]);
  const essentialSpend = topCategories
    .filter(([k]) => ESSENTIAL_CATEGORIES.has(k))
    .reduce((s, [, v]) => s + v, 0);
  const discretionarySpend = Math.max(curExpense - essentialSpend, 0);
  const essentialPct = curExpense > 0 ? Math.round((essentialSpend / curExpense) * 1000) / 10 : 0;

  const overallBudget =
    budgets.find((b) => b.category === 'Overall' && b.month === month)?.limit || 0;

  let score = 50;
  if (curIncome > 0) score += savingsRate >= 20 ? 20 : savingsRate < 0 ? -20 : 8;
  if (overallBudget > 0) score += curExpense <= overallBudget ? 12 : -12;
  if (savingsGoals.length) score += 5;
  score = Math.max(10, Math.min(100, score));

  const months = Object.keys(byMonthExp).filter((m) => m <= month).sort().slice(-6);
  const avgExp = months.length
    ? months.reduce((s, m) => s + byMonthExp[m], 0) / months.length
    : 0;
  const predictedOverall = Math.round(avgExp * 1.05);

  const mean = allExpenses.length
    ? allExpenses.reduce((s, t) => s + Number(t.amount), 0) / allExpenses.length
    : 0;
  const std = allExpenses.length > 1
    ? Math.sqrt(
        allExpenses.reduce((s, t) => s + (Number(t.amount) - mean) ** 2, 0) / allExpenses.length
      )
    : 0;

  const anomalies = allExpenses
    .filter((t) => std > 0 && (Number(t.amount) - mean) / std >= 1.85 && Number(t.amount) >= 1000)
    .map((t) => ({
      id: String(t._id || ''),
      title: t.title,
      category: t.category,
      amount: Number(t.amount),
      date: t.date,
      severity: (Number(t.amount) - mean) / std >= 2.5 ? 'high' : 'medium',
      zScore: Math.round(((Number(t.amount) - mean) / std) * 100) / 100,
      reason: `Above typical transaction (${formatMoneySimple(mean, currency)} avg).`
    }));

  const recs = [];
  if (curIncome > 0 && savingsRate < 20) {
    const gap = Math.max(curIncome * 0.2 - curSavings, 0);
    recs.push({
      priority: 'high',
      title: 'Aim for 20% Monthly Savings',
      detail: `Your savings rate is ${savingsRate}%. Saving ${formatMoneySimple(gap, currency)} more puts you at 20%.`,
      potentialMonthlySaving: Math.round(gap)
    });
  }
  if (!overallBudget && predictedOverall > 0) {
    recs.push({
      priority: 'medium',
      title: 'Set a Monthly Budget Cap',
      detail: `Suggested budget: ${formatMoneySimple(predictedOverall, currency)} based on past spending.`,
      potentialMonthlySaving: Math.round(predictedOverall * 0.08)
    });
  }
  if (!recs.length) {
    recs.push({
      priority: 'low',
      title: 'Keep Logging Consistently',
      detail: 'Add transactions across months for deeper trend insights and predictions.',
      potentialMonthlySaving: 0
    });
  }

  return {
    engine: 'node-fallback-v1',
    month,
    currency,
    expenseAnalyzer: {
      month,
      healthScore: score,
      healthLabel: score >= 80 ? 'Excellent' : score >= 65 ? 'Healthy' : score >= 45 ? 'Needs Attention' : 'At Risk',
      monthlyIncome: curIncome,
      monthlyExpense: curExpense,
      monthlySavings: curSavings,
      savingsRate,
      trendDirection: 'stable',
      monthlyTrendSlope: 0,
      essentialSpend,
      discretionarySpend,
      essentialPercent: essentialPct,
      discretionaryPercent: curExpense > 0 ? Math.round((100 - essentialPct) * 10) / 10 : 0,
      topCategories: topCategories.slice(0, 5).map(([category, amount]) => ({
        category,
        amount,
        share: curExpense > 0 ? Math.round((amount / curExpense) * 1000) / 10 : 0
      })),
      recurringExpenses: []
    },
    budgetPrediction: {
      predictedOverallBudget: predictedOverall,
      currentOverallBudget: overallBudget,
      confidence: months.length >= 4 ? 'High' : months.length >= 2 ? 'Medium' : 'Low',
      monthsAnalyzed: months.length,
      method: 'Moving Average Forecast (Node Engine)',
      categories: Object.entries(catAmounts)
        .map(([category, arr]) => {
          const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
          return {
            category,
            averageMonthly: Math.round(avg),
            predictedNextMonth: Math.round(avg * 1.08),
            currentBudget: budgets.find((b) => b.category === category && b.month === month)?.limit || 0,
            monthsAnalyzed: arr.length
          };
        })
        .sort((a, b) => b.predictedNextMonth - a.predictedNextMonth)
        .slice(0, 6)
    },
    unusualSpending: { count: anomalies.length, items: anomalies.slice(0, 6) },
    savingRecommendations: recs
  };
};

const callGeminiAssistant = async (question, insights) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const systemContext = [
    'You are FinTrack AI Financial Assistant — a concise, helpful, practical personal finance coach.',
    'Answer strictly using the user financial summary below when referencing their numbers. Use bullet points sparingly and keep replies under 140 words.',
    `Summary JSON: ${JSON.stringify(insights)}`
  ].join('\n');

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        { role: 'user', parts: [{ text: `${systemContext}\n\nUser Question: ${question}` }] }
      ],
      generationConfig: { temperature: 0.4, maxOutputTokens: 320 }
    })
  });

  if (!res.ok) return null;
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ? text.trim() : null;
};

const getAIInsights = async (payload) => {
  try {
    return await invokePythonAI({ ...payload, mode: 'insights' });
  } catch {
    return fallbackInsights(payload);
  }
};

const askAIAssistant = async (payload) => {
  const insights = await getAIInsights(payload);

  // 1. Optional live Gemini LLM response grounded with user's data
  try {
    const geminiAnswer = await callGeminiAssistant(payload.question, insights);
    if (geminiAnswer) {
      return {
        answer: geminiAnswer,
        source: 'gemini-ai',
        month: insights.month,
        suggestions: [
          'Where did I spend the most?',
          'Predict my budget for next month',
          'Show unusual expenses',
          'Give me saving tips'
        ]
      };
    }
  } catch {
    // Fall through cleanly to local Python engine
  }

  // 2. Python data-grounded Q&A assistant
  try {
    return await invokePythonAI({ ...payload, mode: 'assistant' });
  } catch {
    const ea = insights.expenseAnalyzer;
    return {
      answer: `For **${ea.month}**, Income is **${formatMoneySimple(ea.monthlyIncome, insights.currency)}**, Expenses are **${formatMoneySimple(ea.monthlyExpense, insights.currency)}**, Net Savings **${formatMoneySimple(ea.monthlySavings, insights.currency)}** (${ea.savingsRate}%), and Health Score **${ea.healthScore}/100**.`,
      source: 'node-fallback-assistant',
      month: insights.month,
      suggestions: [
        'Where did I spend the most?',
        'Predict my budget for next month',
        'Show unusual expenses',
        'Give me saving tips'
      ]
    };
  }
};

module.exports = { getAIInsights, askAIAssistant };
