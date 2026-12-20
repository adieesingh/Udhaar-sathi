const express = require('express');
const path = require('path');
const agent = require('./agent');
const credit = require('./credit');
const growth = require('./growth');
const { seed } = require('./seed');

const app = express();
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(503).json({ error: e.message }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db = seed();
const now = () => new Date();
const log = (type, text) => db.events.unshift({ t: now().toISOString(), type, text });
const custOf = (due) => db.customers.find((c) => c.id === due.customerId);
const isOverdue = (d) => d.status !== 'paid' && d.dueDate < agent.iso(now());
const invalidateCredit = () => { db.creditCache = null; db.productsCache = null; db.growthCache = null; };

// ---------- Guardrails (RBI fair-practice style, DPDP consent) ----------
const MAX_REMINDERS_PER_WEEK = 3;
const CALL_START = 8;
const CALL_END = 19;

function canContact(due, customer) {
  if (customer.optedOut) return { ok: false, reason: 'Customer opted out (STOP). No further contact.' };
  if (due.status === 'disputed') return { ok: false, reason: 'Due is disputed. Contact paused until merchant resolves it.' };
  if (due.status === 'paid') return { ok: false, reason: 'Already paid.' };
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const recent = due.reminders.filter((t) => new Date(t).getTime() > weekAgo).length;
  if (recent >= MAX_REMINDERS_PER_WEEK) return { ok: false, reason: `Max ${MAX_REMINDERS_PER_WEEK} reminders per week reached.` };
  if (!db.settings.demoMode) {
    const h = now().getHours();
    if (h < CALL_START || h >= CALL_END) return { ok: false, reason: `Outside allowed contact hours (${CALL_START}:00-${CALL_END}:00).` };
  }
  return { ok: true };
}

function view(due) {
  const c = custOf(due);
  return {
    ...due,
    customer: c,
    overdue: isOverdue(due),
    daysOverdue: isOverdue(due) ? Math.round((new Date(agent.iso(now())) - new Date(due.dueDate)) / 86400000) : 0,
  };
}

function summary() {
  const open = db.dues.filter((d) => d.status !== 'paid');
  const overdue = open.filter(isOverdue);
  const paid = db.dues.filter((d) => d.status === 'paid');
  const sum = (a) => a.reduce((s, d) => s + d.amount, 0);
  const totalAmt = sum(db.dues);
  return {
    outstanding: sum(open),
    overdue: sum(overdue),
    recovered: sum(paid),
    recoveryRate: totalAmt ? Math.round((sum(paid) / totalAmt) * 100) : 0,
    promised: sum(db.dues.filter((d) => d.status === 'promised')),
    openCount: open.length,
  };
}

function buildDuesSignals() {
  return db.dues
    .filter((d) => d.status !== 'paid')
    .map((d) => {
      const c = custOf(d);
      const lastCustMsg = [...d.messages].reverse().find((m) => m.from === 'customer');
      const lastAgentReply = [...d.messages].reverse().find((m) => m.from === 'agent' && m.intent);
      return {
        customer: c.name,
        amount: d.amount,
        status: d.status,
        promiseDate: d.promiseDate,
        daysOverdue: isOverdue(d) ? Math.round((new Date(agent.iso(now())) - new Date(d.dueDate)) / 86400000) : 0,
        optedOut: !!c.optedOut,
        lastReply: lastCustMsg ? lastCustMsg.text.slice(0, 80) : null,
        lastIntent: lastAgentReply ? lastAgentReply.intent : null,
      };
    });
}

function buildMerchantSignals() {
  const s = summary();
  const disputedCount = db.dues.filter((d) => d.status === 'disputed').length;
  const promisedCount = db.dues.filter((d) => d.status === 'promised').length;
  const optedOutCount = db.customers.filter((c) => c.optedOut).length;
  return {
    openAmount: s.outstanding,
    overdueAmount: s.overdue,
    openCount: s.openCount,
    recoveryRate: s.recoveryRate,
    promisedCount,
    disputedCount,
    optedOutCount,
    cashPayments: (db.paymentModes && db.paymentModes.cash) || 0,
    upiPayments: (db.paymentModes && db.paymentModes.upi) || 0,
    recoveredTotal: db.recoveredTotal || 0,
    hasActiveLoan: !!(db.loan && db.loan.outstanding > 0),
    loanOutstanding: db.loan ? db.loan.outstanding : 0,
    interestedProducts: db.interestedProducts || [],
  };
}

// ---------- API ----------
app.get('/api/state', async (req, res) => {
  res.json({
    merchant: db.merchant,
    settings: db.settings,
    aiEngine: agent.engineLabel(),
    summary: summary(),
    dues: db.dues.map(view),
    loan: db.loan,
    events: db.events.slice(0, 30),
    guardrails: { MAX_REMINDERS_PER_WEEK, CALL_START, CALL_END },
  });
});

app.post('/api/settings', (req, res) => {
  if (typeof req.body.demoMode === 'boolean') db.settings.demoMode = req.body.demoMode;
  res.json(db.settings);
});

app.post('/api/reset', (req, res) => {
  db = seed();
  invalidateCredit();
  res.json({ ok: true });
});

app.post('/api/dues', (req, res) => {
  const { name, phone, amount, dueInDays, lang } = req.body;
  const amt = Number(amount);
  if (!name || !(amt > 0)) return res.status(400).json({ error: 'Name and a positive amount are required' });
  let c = db.customers.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
  if (!c) {
    c = { id: 'c' + (db.customers.length + 1), name, phone: phone || '+91 90000 00000', lang: ['hi', 'mr', 'en'].includes(lang) ? lang : 'hi' };
    db.customers.push(c);
  }
  const id = 'd' + (db.dues.length + 1);
  const days = Number.isFinite(Number(dueInDays)) ? Number(dueInDays) : 7;
  db.dues.push({
    id,
    customerId: c.id,
    amount: amt,
    dueDate: agent.iso(agent.addDays(now(), days)),
    status: 'open',
    promiseDate: null,
    reminders: [],
    messages: [],
    upiLink: `upi://pay?pa=rameshstore@paytm&pn=Ramesh%20General%20Store&am=${amt}&tn=Udhaar%20${id}`,
    paidAt: null,
  });
  invalidateCredit();
  log('due', `New due added: ${c.name} owes ₹${amt}`);
  res.json({ ok: true, id });
});

app.post('/api/dues/:id/remind', wrap(async (req, res) => {
  const due = db.dues.find((d) => d.id === req.params.id);
  if (!due) return res.status(404).json({ error: 'Due not found' });
  const c = custOf(due);
  const check = canContact(due, c);
  if (!check.ok) {
    log('guardrail', `Blocked reminder to ${c.name}: ${check.reason}`);
    return res.status(409).json({ error: check.reason, guardrail: true });
  }
  const out = await agent.generateReminder({ customer: c, merchant: db.merchant, due, reminderCount: due.reminders.length });
  due.reminders.push(now().toISOString());
  due.messages.push({ from: 'agent', text: out.text, t: now().toISOString(), engine: out.engine });
  log('reminder', `AI agent sent reminder #${due.reminders.length} to ${c.name} (${c.lang.toUpperCase()}) for ₹${due.amount}`);
  res.json({ ok: true, message: out.text, engine: out.engine });
}));

app.post('/api/dues/:id/reply', wrap(async (req, res) => {
  const due = db.dues.find((d) => d.id === req.params.id);
  if (!due) return res.status(404).json({ error: 'Due not found' });
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Empty reply' });
  const c = custOf(due);
  due.messages.push({ from: 'customer', text, t: now().toISOString() });

  const r = await agent.interpretReply({ customer: c, due, text, today: now() });
  let status = due.status;
  let eventText = '';

  if (r.intent === 'promise') {
    status = 'promised';
    due.promiseDate = r.promiseDate;
    eventText = `${c.name} promised to pay ₹${due.amount} on ${r.promiseDate}. Follow-up scheduled.`;
  } else if (r.intent === 'dispute') {
    status = 'disputed';
    eventText = `${c.name} disputes the ₹${due.amount} due. Reminders paused, merchant alerted.`;
  } else if (r.intent === 'opt_out') {
    c.optedOut = true;
    eventText = `${c.name} opted out. No further contact.`;
  } else if (r.intent === 'claims_paid') {
    eventText = `${c.name} says they have paid ₹${due.amount}. Merchant to verify.`;
  } else if (r.intent === 'cannot_pay') {
    eventText = `${c.name} cannot pay right now. Flagged for merchant (partial payment possible).`;
  } else {
    eventText = `${c.name} replied but intent unclear. Agent asked for a date.`;
  }
  due.status = status;
  due.messages.push({ from: 'agent', text: r.reply, t: now().toISOString(), engine: r.engine, intent: r.intent, promiseDate: r.promiseDate });
  invalidateCredit();
  log('reply', eventText);
  res.json({ ok: true, intent: r.intent, promiseDate: r.promiseDate, reply: r.reply, engine: r.engine });
}));

app.post('/api/dues/:id/resolve', (req, res) => {
  const due = db.dues.find((d) => d.id === req.params.id);
  if (!due) return res.status(404).json({ error: 'Due not found' });
  if (due.status === 'disputed') due.status = 'open';
  invalidateCredit();
  log('due', `Merchant resolved dispute for ${custOf(due).name}. Due reopened.`);
  res.json({ ok: true });
});

app.post('/api/dues/:id/pay', (req, res) => {
  const due = db.dues.find((d) => d.id === req.params.id);
  if (!due) return res.status(404).json({ error: 'Due not found' });
  if (due.status === 'paid') return res.status(409).json({ error: 'Already paid' });
  const mode = req.body && req.body.mode === 'cash' ? 'cash' : 'upi';
  const c = custOf(due);
  const wasLate = isOverdue(due);
  due.status = 'paid';
  due.paidAt = now().toISOString();
  db.history.push({ customerId: due.customerId, amount: due.amount, onTime: !wasLate });
  const split = credit.applyCollection(db, due.amount, mode);
  if (!db.paymentModes) db.paymentModes = { upi: 0, cash: 0 };
  db.paymentModes[mode] = (db.paymentModes[mode] || 0) + 1;
  db.recoveredTotal += due.amount;
  invalidateCredit();
  due.messages.push({
    from: 'system',
    text: mode === 'cash'
      ? `Cash payment of ₹${due.amount} logged by merchant for ${c.name}.`
      : `UPI payment of ₹${due.amount} received from ${c.name}.`,
    t: now().toISOString(),
  });
  let msg = mode === 'cash'
    ? `₹${due.amount} cash recorded from ${c.name}.`
    : `₹${due.amount} collected from ${c.name} via UPI.`;
  if (split.toLoan > 0) {
    msg += mode === 'cash'
      ? ` ₹${split.toLoan} auto-repaid from Paytm balance towards loan.`
      : ` ₹${split.toLoan} auto-repaid towards loan, ₹${split.toMerchant} to merchant.`;
  }
  if (split.queuedForQrSettlement > 0) {
    msg += ` ₹${split.queuedForQrSettlement} queued for next QR settlement.`;
  }
  log('payment', msg);
  res.json({ ok: true, split });
});

app.get('/api/credit', wrap(async (req, res) => {
  if (!db.creditCache) {
    const baseProfile = credit.creditProfile(db);
    const duesSummary = buildDuesSignals();
    const assessment = await agent.assessCredit({ profile: baseProfile, merchant: db.merchant, duesSummary });
    const profile = credit.applyAiAdjustment(baseProfile, assessment);
    db.creditCache = {
      profile,
      assessment,
      explanation: { text: assessment.merchantExplanation, engine: assessment.engine },
    };
  }
  res.json({ ...db.creditCache, loan: db.loan });
}));

app.post('/api/credit/accept', (req, res) => {
  try {
    const effectiveLimit = db.creditCache ? db.creditCache.profile.limit : credit.creditProfile(db).limit;
    const loan = credit.takeLoan(db, Number(req.body.amount), effectiveLimit);
    invalidateCredit();
    log('credit', `Merchant accepted working capital of ₹${loan.principal} (fee ₹${loan.fee}). Auto-repays from customer collections.`);
    res.json({ ok: true, loan });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/recommendations', wrap(async (req, res) => {
  const force = req.query.refresh === '1';
  const signals = buildMerchantSignals();
  if (!db.productsCache || force) {
    const profile = db.creditCache ? db.creditCache.profile : credit.creditProfile(db);
    const result = await agent.recommendPaytmProducts({ merchant: db.merchant, profile, signals });
    db.productsCache = result;
  }
  res.json({
    ...db.productsCache,
    signals,
    interestedProducts: db.interestedProducts || [],
    catalog: agent.PAYTM_PRODUCTS,
  });
}));

app.post('/api/recommendations/interest', (req, res) => {
  const productId = String(req.body?.productId || '').trim();
  const prod = agent.PAYTM_PRODUCTS.find((p) => p.id === productId);
  if (!prod) return res.status(400).json({ error: 'Unknown Paytm product ID' });
  if (!db.interestedProducts) db.interestedProducts = [];
  if (!db.interestedProducts.includes(productId)) {
    db.interestedProducts.push(productId);
    log('product', `Merchant requested interest in ${prod.name} (demo).`);
  }
  res.json({ ok: true, product: prod, interestedProducts: db.interestedProducts });
});

// ---------- Growth & Surplus Coach API ----------
app.get('/api/growth', wrap(async (req, res) => {
  const force = req.query.refresh === '1';
  const gState = growth.getGrowthState(db);
  const profile = growth.computeGrowthProfile(db);
  if (!db.growthCache || force) {
    const signals = buildMerchantSignals();
    db.growthCache = await agent.generateGrowthPlan({ merchant: db.merchant, growthProfile: profile, signals });
  }
  const projections = {};
  if (profile.safeToInvest) {
    for (const id of growth.ALLOWED_SWEEP_TYPES) {
      projections[id] = {
        min: growth.computeMonthlyProjection(profile.suggestedDailyMin, id),
        max: growth.computeMonthlyProjection(profile.suggestedDailyMax, id),
      };
    }
  }
  res.json({
    profile,
    projections,
    advice: db.growthCache,
    savingsPlan: gState.savingsPlan,
    sweepMeta: growth.SWEEP_META,
    dailyLogs: gState.dailyLogs.slice(-10),
    coachMessages: gState.coachMessages.slice(-20),
  });
}));

app.post('/api/growth/stock', (req, res) => {
  try {
    const out = growth.recordStockPurchase(db, req.body?.amount, req.body?.note);
    invalidateCredit();
    log('growth', `Merchant logged stock (maal) purchase of ₹${out.amount.toLocaleString('en-IN')}. Balance ₹${out.balanceAfter.toLocaleString('en-IN')}.`);
    res.json({ ok: true, ...out, profile: growth.computeGrowthProfile(db) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/growth/simulate-day', (req, res) => {
  try {
    const { entry, profile } = growth.simulateSalesDay(db, req.body?.boostPct ?? 35);
    invalidateCredit();
    let msg = `Day ${entry.day} Paytm QR sales: ₹${entry.sales.toLocaleString('en-IN')} (${entry.boostPct >= 0 ? '+' : ''}${entry.boostPct}% vs baseline).`;
    if (entry.toLoan > 0) msg += ` ₹${entry.toLoan.toLocaleString('en-IN')} auto-routed to loan.`;
    if (entry.sweptToSavings > 0) msg += ` ₹${entry.sweptToSavings.toLocaleString('en-IN')} swept to savings.`;
    log('growth', msg);
    res.json({ ok: true, entry, profile });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/growth/sweep', (req, res) => {
  try {
    if (req.body?.action === 'pause') {
      const plan = growth.pauseSavingsPlan(db);
      invalidateCredit();
      if (plan) log('growth', `Daily savings sweep paused (${plan.label}).`);
      return res.json({ ok: true, savingsPlan: plan, profile: growth.computeGrowthProfile(db) });
    }
    const plan = growth.activateSavingsPlan(db, {
      type: req.body?.type,
      dailyAmount: req.body?.dailyAmount,
      consent: !!req.body?.consent,
    });
    invalidateCredit();
    log('growth', `Opt-in daily sweep enabled: ₹${plan.dailyAmount}/day into ${plan.label}.`);
    res.json({ ok: true, savingsPlan: plan, profile: growth.computeGrowthProfile(db) });
  } catch (e) {
    res.status(e.guardrail ? 409 : 400).json({ error: e.message, guardrail: !!e.guardrail });
  }
});

app.post('/api/growth/ask', wrap(async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Please type a question for the AI Coach.' });
  const gState = growth.getGrowthState(db);
  const profile = growth.computeGrowthProfile(db);
  gState.coachMessages.push({ from: 'merchant', text, t: now().toISOString() });
  const out = await agent.askGrowthCoach({
    merchant: db.merchant,
    growthProfile: profile,
    question: text,
    history: gState.coachMessages,
  });
  const aiMsg = { from: 'ai', text: out.reply, actionTag: out.actionTag, safeAmountHint: out.safeAmountHint, engine: out.engine, t: now().toISOString() };
  gState.coachMessages.push(aiMsg);
  res.json({ ok: true, message: aiMsg, profile });
}));

const PORT = process.env.PORT || 3000;
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});
if (require.main === module) {
  app.listen(PORT, () => console.log(`Udhaar Saathi running on http://localhost:${PORT}  [AI: ${agent.engineLabel()}]`));
}
module.exports = app;
