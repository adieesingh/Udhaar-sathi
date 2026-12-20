// Deterministic post-loan growth & surplus savings waterfall for Udhaar Saathi.
// Keeps financial priority checks (loan-first, restock buffer, capped surplus %)
// strictly in code so the AI coach can never bypass safety guardrails.

const RESTOCK_BUFFER_MIN = 8000;
const MIN_GROWTH_PCT = 10; // require >= 10% verified daily QR lift vs baseline
const SURPLUS_SWEEP_MIN_PCT = 10; // 10% of extra daily lift
const SURPLUS_SWEEP_MAX_PCT = 20; // 20% of extra daily lift
const MAX_DEMO_DAILY_SWEEP = 500; // hard cap per day for demo safety
const ILLUSTRATIVE_GOLD_PRICE_PER_GM = 9500; // illustrative 24K gold demo rate (prices fluctuate)
const ILLUSTRATIVE_GOAL_AMOUNT = 10000; // milestone target for SIP / Safe Jar
const ALLOWED_SWEEP_TYPES = ['paytm_gold', 'liquid_sip', 'emergency_jar'];

const SWEEP_META = {
  paytm_gold: {
    id: 'paytm_gold',
    label: 'Paytm Gold',
    assumedAnnualPct: 8,
    partnerNote: 'Illustrative example (~8% p.a.); gold prices fluctuate, not guaranteed.',
  },
  liquid_sip: {
    id: 'liquid_sip',
    label: 'Paytm SIP',
    assumedAnnualPct: 10,
    partnerNote: 'Illustrative example (~10% p.a. via licensed partner); market-linked, not guaranteed.',
  },
  emergency_jar: {
    id: 'emergency_jar',
    label: 'Safe Jar',
    assumedAnnualPct: 0,
    partnerNote: 'Pure liquid cash saved for lean sales days (0% illustrative).',
  },
};

function computeMonthlyProjection(dailyAmount, type = 'paytm_gold') {
  const meta = SWEEP_META[type] || SWEEP_META.paytm_gold;
  const daily = Math.max(0, Math.round(Number(dailyAmount) || 0));
  const monthlySaved = daily * 30;
  const annualRate = (meta.assumedAnnualPct || 0) / 100;
  const calc = (months) => {
    const principal = monthlySaved * months;
    if (!monthlySaved || annualRate <= 0) {
      return { principal, estTotal: principal, estExtra: 0 };
    }
    const r = annualRate / 12;
    const estTotal = Math.round(monthlySaved * ((Math.pow(1 + r, months) - 1) / r) * (1 + r));
    return { principal, estTotal, estExtra: Math.max(0, estTotal - principal) };
  };
  return {
    type: meta.id,
    label: meta.label,
    dailyAmount: daily,
    monthlySaved,
    assumedAnnualPct: meta.assumedAnnualPct,
    isGuaranteed: false,
    months6: calc(6),
    months12: calc(12),
  };
}

function computeDaysProjection(dailyAmount, days = 365, type = 'liquid_sip') {
  const meta = SWEEP_META[type] || SWEEP_META.liquid_sip;
  const daily = Math.max(0, Math.round(Number(dailyAmount) || 0));
  const clampedDays = Math.max(1, Math.min(1825, Math.round(Number(days) || 365)));
  const invested = daily * clampedDays;
  const annualRate = (meta.assumedAnnualPct || 0) / 100;
  let estTotal = invested;
  if (invested > 0 && annualRate > 0) {
    const r = annualRate / 12;
    const months = clampedDays / 30;
    const monthlyP = daily * 30;
    estTotal = Math.max(invested, Math.round(monthlyP * ((Math.pow(1 + r, months) - 1) / r) * (1 + r)));
  }
  return {
    type: meta.id,
    label: meta.label,
    dailyAmount: daily,
    days: clampedDays,
    invested,
    estTotal,
    estExtra: Math.max(0, estTotal - invested),
    assumedAnnualPct: meta.assumedAnnualPct,
    isGuaranteed: false,
  };
}

function computeGoalTimeline(dailyAmount, type = 'paytm_gold') {
  const daily = Math.max(0, Math.round(Number(dailyAmount) || 0));
  if (type === 'paytm_gold') {
    return {
      type,
      goalLabel: '1 gm Paytm Gold',
      targetAmount: ILLUSTRATIVE_GOLD_PRICE_PER_GM,
      days: daily > 0 ? Math.ceil(ILLUSTRATIVE_GOLD_PRICE_PER_GM / daily) : null,
      note: `Illustrative ₹${ILLUSTRATIVE_GOLD_PRICE_PER_GM.toLocaleString('en-IN')}/gm rate (prices fluctuate)`,
    };
  }
  const label = type === 'liquid_sip' ? '₹10,000 SIP Goal' : '₹10,000 Safe Jar';
  const note = type === 'liquid_sip' ? 'Principal contributed (market-linked)' : 'Liquid cash reserve';
  return {
    type,
    goalLabel: label,
    targetAmount: ILLUSTRATIVE_GOAL_AMOUNT,
    days: daily > 0 ? Math.ceil(ILLUSTRATIVE_GOAL_AMOUNT / daily) : null,
    note,
  };
}

function roundTo50(n) {
  return Math.floor(Math.max(0, n) / 50) * 50;
}

function getGrowthState(db) {
  if (!db.growth) {
    db.growth = {
      restockBuffer: RESTOCK_BUFFER_MIN,
      stockSpendTotal: 0,
      dailyLogs: [],
      savingsPlan: null,
      coachMessages: [],
    };
  }
  return db.growth;
}

function computeGrowthProfile(db) {
  const g = getGrowthState(db);
  const baselineDaily = Math.round(db.merchant.monthlySales / 30);
  const logs = g.dailyLogs || [];
  const recentLogs = logs.slice(-7);
  const recentAvgDaily = recentLogs.length
    ? Math.round(recentLogs.reduce((s, x) => s + x.sales, 0) / recentLogs.length)
    : baselineDaily;

  const dailyDelta = recentAvgDaily - baselineDaily;
  const growthPct = baselineDaily > 0 ? Math.round((dailyDelta / baselineDaily) * 100) : 0;
  const loanActive = !!(db.loan && db.loan.outstanding > 0);
  const loanOutstanding = db.loan ? db.loan.outstanding : 0;
  const balance = db.merchant.balance;
  const restockBuffer = Math.max(RESTOCK_BUFFER_MIN, g.restockBuffer || RESTOCK_BUFFER_MIN);
  const bufferMet = balance >= restockBuffer;
  const hasGrowthLift = recentLogs.length > 0 && growthPct >= MIN_GROWTH_PCT;

  // Deterministic Priority Waterfall Gate
  let stage = 'ready_to_save';
  let recommendedAction = 'save_surplus';
  let safeToInvest = false;
  let blockReason = null;
  let suggestedDailyMin = 0;
  let suggestedDailyMax = 0;

  if (loanActive) {
    stage = 'loan_first';
    recommendedAction = 'repay_loan';
    blockReason = `Active loan balance of ₹${loanOutstanding.toLocaleString('en-IN')} must be cleared before suggesting Gold/SIP.`;
  } else if (!bufferMet) {
    stage = 'build_buffer';
    recommendedAction = 'keep_liquid';
    blockReason = `Cash balance ₹${balance.toLocaleString('en-IN')} is below the ₹${restockBuffer.toLocaleString('en-IN')} restock buffer.`;
  } else if (!hasGrowthLift) {
    stage = 'awaiting_growth';
    recommendedAction = 'grow_sales';
    blockReason = recentLogs.length
      ? `Daily QR growth is ${growthPct}% (minimum +${MIN_GROWTH_PCT}% required to confirm extra surplus).`
      : 'No post-loan daily Paytm QR sales logged yet. Log or simulate boosted daily sales to detect real surplus.';
  } else {
    safeToInvest = true;
    const rawMin = roundTo50((dailyDelta * SURPLUS_SWEEP_MIN_PCT) / 100);
    const rawMax = Math.min(MAX_DEMO_DAILY_SWEEP, roundTo50((dailyDelta * SURPLUS_SWEEP_MAX_PCT) / 100));
    suggestedDailyMax = Math.max(50, rawMax);
    suggestedDailyMin = Math.min(suggestedDailyMax, Math.max(50, rawMin));
  }

  return {
    baselineDaily,
    recentAvgDaily,
    dailyDelta,
    monthlyExtraSales: Math.max(0, dailyDelta * 30),
    growthPct,
    daysLogged: logs.length,
    stockSpendTotal: g.stockSpendTotal || 0,
    loanActive,
    loanOutstanding,
    balance,
    restockBuffer,
    bufferMet,
    hasGrowthLift,
    stage,
    recommendedAction,
    safeToInvest,
    blockReason,
    suggestedDailyMin,
    suggestedDailyMax,
    surplusMinPct: SURPLUS_SWEEP_MIN_PCT,
    surplusMaxPct: SURPLUS_SWEEP_MAX_PCT,
    maxDemoDailySweep: MAX_DEMO_DAILY_SWEEP,
    goldGoal: safeToInvest
      ? {
          pricePerGm: ILLUSTRATIVE_GOLD_PRICE_PER_GM,
          daysAtMin: Math.ceil(ILLUSTRATIVE_GOLD_PRICE_PER_GM / suggestedDailyMin),
          daysAtMax: Math.ceil(ILLUSTRATIVE_GOLD_PRICE_PER_GM / suggestedDailyMax),
          halfGmDaysAtMin: Math.ceil((ILLUSTRATIVE_GOLD_PRICE_PER_GM / 2) / suggestedDailyMin),
        }
      : null,
    sipExample: safeToInvest ? computeDaysProjection(suggestedDailyMin, 365, 'liquid_sip') : null,
    hasActiveSweep: !!(g.savingsPlan && !g.savingsPlan.paused),
  };
}

function recordStockPurchase(db, amount, note) {
  const g = getGrowthState(db);
  const amt = Math.round(Number(amount));
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('Stock amount must be a positive number.');
  if (amt > db.merchant.balance) {
    throw new Error(`Insufficient balance (₹${db.merchant.balance.toLocaleString('en-IN')} available).`);
  }
  db.merchant.balance -= amt;
  g.stockSpendTotal = (g.stockSpendTotal || 0) + amt;
  return {
    amount: amt,
    note: String(note || 'Wholesale stock (maal) purchase').trim().slice(0, 80),
    stockSpendTotal: g.stockSpendTotal,
    balanceAfter: db.merchant.balance,
  };
}

function simulateSalesDay(db, boostPct = 35) {
  const g = getGrowthState(db);
  const clampedBoost = Math.max(-20, Math.min(80, Math.round(Number(boostPct) || 0)));
  const baselineDaily = Math.round(db.merchant.monthlySales / 30);
  const sales = Math.round(baselineDaily * (1 + clampedBoost / 100));
  const extraLift = Math.max(0, sales - baselineDaily);
  const day = g.dailyLogs.length + 1;
  const date = new Date(Date.now() + (day - 1) * 86400000).toISOString().slice(0, 10);

  let toLoan = 0;
  if (db.loan && db.loan.outstanding > 0 && extraLift > 0) {
    // Realistic closed-loop demo: 50% of extra QR lift accelerates loan clearance
    toLoan = Math.min(db.loan.outstanding, Math.round(extraLift * 0.5));
    db.loan.outstanding -= toLoan;
    db.loan.repaid += toLoan;
  }

  // Credit net lift (or full net delta) to merchant balance so demo stays intuitive
  const netDeltaToBalance = extraLift > 0 ? extraLift - toLoan : 0;
  db.merchant.balance += netDeltaToBalance;

  let sweptToSavings = 0;
  if (g.savingsPlan && !g.savingsPlan.paused) {
    const profileAfter = computeGrowthProfile(db);
    if (!profileAfter.loanActive && profileAfter.bufferMet && g.savingsPlan.dailyAmount <= db.merchant.balance) {
      sweptToSavings = g.savingsPlan.dailyAmount;
      db.merchant.balance -= sweptToSavings;
      g.savingsPlan.totalSaved += sweptToSavings;
      g.savingsPlan.sweepCount = (g.savingsPlan.sweepCount || 0) + 1;
    }
  }

  const entry = {
    day,
    date,
    sales,
    baselineDaily,
    boostPct: clampedBoost,
    extraLift,
    toLoan,
    sweptToSavings,
    isPostLoan: !!(db.loan || g.stockSpendTotal > 0),
  };
  g.dailyLogs.push(entry);
  return { entry, profile: computeGrowthProfile(db) };
}

function activateSavingsPlan(db, { type, dailyAmount, consent }) {
  const g = getGrowthState(db);
  const profile = computeGrowthProfile(db);

  if (!consent) {
    const err = new Error('Explicit opt-in consent is required to start a daily savings sweep.');
    err.guardrail = true;
    throw err;
  }
  if (!ALLOWED_SWEEP_TYPES.includes(type)) {
    throw new Error('Invalid savings option. Choose paytm_gold, liquid_sip, or emergency_jar.');
  }
  if (!profile.safeToInvest) {
    const err = new Error(profile.blockReason || 'Surplus sweep is currently blocked by safety guardrails.');
    err.guardrail = true;
    throw err;
  }
  const amt = Math.round(Number(dailyAmount));
  if (!Number.isFinite(amt) || amt < 50 || amt > profile.suggestedDailyMax) {
    const err = new Error(`Daily amount must be between ₹50 and ₹${profile.suggestedDailyMax} (capped at ${SURPLUS_SWEEP_MAX_PCT}% of extra QR growth, max ₹${MAX_DEMO_DAILY_SWEEP}/day).`);
    err.guardrail = true;
    throw err;
  }

  const prevSaved = g.savingsPlan && g.savingsPlan.type === type ? g.savingsPlan.totalSaved : 0;
  g.savingsPlan = {
    type,
    label: SWEEP_META[type].label,
    partnerNote: SWEEP_META[type].partnerNote,
    dailyAmount: amt,
    totalSaved: prevSaved,
    sweepCount: g.savingsPlan && g.savingsPlan.type === type ? g.savingsPlan.sweepCount || 0 : 0,
    startedAt: new Date().toISOString(),
    paused: false,
  };
  return g.savingsPlan;
}

function pauseSavingsPlan(db) {
  const g = getGrowthState(db);
  if (!g.savingsPlan) return null;
  g.savingsPlan.paused = true;
  return g.savingsPlan;
}

module.exports = {
  RESTOCK_BUFFER_MIN,
  MIN_GROWTH_PCT,
  SURPLUS_SWEEP_MIN_PCT,
  SURPLUS_SWEEP_MAX_PCT,
  MAX_DEMO_DAILY_SWEEP,
  ILLUSTRATIVE_GOLD_PRICE_PER_GM,
  ILLUSTRATIVE_GOAL_AMOUNT,
  ALLOWED_SWEEP_TYPES,
  SWEEP_META,
  getGrowthState,
  computeGrowthProfile,
  computeMonthlyProjection,
  computeDaysProjection,
  computeGoalTimeline,
  recordStockPurchase,
  simulateSalesDay,
  activateSavingsPlan,
  pauseSavingsPlan,
};
