const assert = require('assert');
const credit = require('./credit');
const growth = require('./growth');
const agent = require('./agent');
const { seed } = require('./seed');
const app = require('./server');

function testCreditUnitLogic() {
  const db = seed();
  const base = credit.creditProfile(db);
  assert.strictEqual(base.cashFlowCap, Math.round(db.merchant.monthlySales * 0.25), '25% QR cash-flow cap');

  // Anti-gaming check: adding huge self-reported udhaar cannot breach the 25% verified sales cap
  db.dues.push({
    id: 'fake1',
    customerId: 'c1',
    amount: 500000,
    dueDate: '2026-12-20',
    status: 'open',
    promiseDate: null,
    reminders: [],
    messages: [],
    upiLink: 'upi://pay?pa=test',
    paidAt: null,
  });
  const inflated = credit.creditProfile(db);
  assert(inflated.limit <= inflated.cashFlowCap, 'Self-reported dues must never exceed 25% QR cash-flow cap');

  // Bounded AI adjustment check (-15% to +10%)
  const hi = credit.applyAiAdjustment(base, { adjustmentPct: 90 });
  assert(hi.aiAdjustmentPct === 10, 'AI boost clamped at +10%');
  const lo = credit.applyAiAdjustment(base, { adjustmentPct: -80 });
  assert(lo.aiAdjustmentPct === -15, 'AI penalty clamped at -15%');

  // Cash-paid collection settlement check
  const db2 = seed();
  const loan = credit.takeLoan(db2, 4000, 4000);
  assert.strictEqual(loan.principal, 4000);
  const cashSplit = credit.applyCollection(db2, 1000, 'cash');
  assert.strictEqual(cashSplit.mode, 'cash');
  assert.strictEqual(cashSplit.toLoan, 500, '50% of cash payment settled from merchant Paytm balance');
  const upiSplit = credit.applyCollection(db2, 1000, 'upi');
  assert.strictEqual(upiSplit.mode, 'upi');
  assert.strictEqual(upiSplit.toLoan, 500, '50% of UPI payment auto-repaid loan');
  assert.strictEqual(upiSplit.toMerchant, 500, '50% of UPI payment settled to merchant');
  assert(Array.isArray(agent.PAYTM_PRODUCTS) && agent.PAYTM_PRODUCTS.length >= 5, 'Paytm product catalog present');
  console.log('PASS: credit.js unit tests (25% anti-gaming cap, bounded AI adjustment, UPI & cash splits)');
}

function testGrowthUnitLogic() {
  const db = seed();

  // 0. Pre-seeded demo state starts ready with +35% lift & 1 gm Paytm Gold timeline
  let gpSeeded = growth.computeGrowthProfile(db);
  assert.strictEqual(gpSeeded.stage, 'ready_to_save');
  assert.strictEqual(gpSeeded.growthPct, 35);
  assert(gpSeeded.goldGoal && gpSeeded.goldGoal.pricePerGm === growth.ILLUSTRATIVE_GOLD_PRICE_PER_GM);
  assert.strictEqual(gpSeeded.goldGoal.daysAtMin, Math.ceil(9500 / gpSeeded.suggestedDailyMin));
  assert(gpSeeded.sipExample && gpSeeded.sipExample.days === 365 && gpSeeded.sipExample.estExtra > 0);
  assert.strictEqual(growth.computeGoalTimeline(200, 'paytm_gold').days, 48);
  const dpJar = growth.computeDaysProjection(200, 365, 'emergency_jar');
  assert.strictEqual(dpJar.invested, 73000);
  assert.strictEqual(dpJar.estExtra, 0);
  assert.strictEqual(dpJar.isGuaranteed, false);
  const dpSip = growth.computeDaysProjection(200, 365, 'liquid_sip');
  assert.strictEqual(dpSip.invested, 73000);
  assert(dpSip.estTotal > 73000 && dpSip.estExtra > 0);
  assert.strictEqual(dpSip.isGuaranteed, false);

  // 1. Empty logs, no loan, buffer ok -> awaiting_growth
  db.growth.dailyLogs = [];
  let gp = growth.computeGrowthProfile(db);
  assert.strictEqual(gp.stage, 'awaiting_growth');
  assert.strictEqual(gp.safeToInvest, false);
  assert.strictEqual(gp.goldGoal, null);
  assert.strictEqual(gp.sipExample, null);

  // 2. Active loan -> loan_first (blocks Gold/SIP)
  credit.takeLoan(db, 4000, 4000);
  gp = growth.computeGrowthProfile(db);
  assert.strictEqual(gp.stage, 'loan_first');
  assert.strictEqual(gp.safeToInvest, false);
  assert.throws(() => growth.activateSavingsPlan(db, { type: 'paytm_gold', dailyAmount: 100, consent: true }), /Active loan/);

  // 3. Clear loan, drain balance below restock buffer -> build_buffer
  db.loan.outstanding = 0;
  db.loan.repaid = db.loan.total;
  growth.recordStockPurchase(db, db.merchant.balance - 5000, 'Maal');
  gp = growth.computeGrowthProfile(db);
  assert.strictEqual(gp.stage, 'build_buffer');
  assert.strictEqual(gp.safeToInvest, false);
  assert.throws(() => growth.activateSavingsPlan(db, { type: 'paytm_gold', dailyAmount: 100, consent: true }), /restock buffer/);

  // 4. Restore buffer + simulate +35% post-loan QR day -> ready_to_save
  db.merchant.balance = 12000;
  const sim1 = growth.simulateSalesDay(db, 35);
  assert(sim1.entry.sales > sim1.entry.baselineDaily, 'Boosted day beats baseline');
  gp = growth.computeGrowthProfile(db);
  assert.strictEqual(gp.stage, 'ready_to_save');
  assert.strictEqual(gp.safeToInvest, true);
  assert(gp.suggestedDailyMax <= growth.MAX_DEMO_DAILY_SWEEP, 'Hard daily cap respected');
  assert(gp.suggestedDailyMin >= 50 && gp.suggestedDailyMin <= gp.suggestedDailyMax);

  // 5. Consent & cap enforcement
  assert.throws(() => growth.activateSavingsPlan(db, { type: 'paytm_gold', dailyAmount: gp.suggestedDailyMin, consent: false }), /consent/);
  assert.throws(() => growth.activateSavingsPlan(db, { type: 'paytm_gold', dailyAmount: gp.suggestedDailyMax + 50, consent: true }), /capped/);

  // 6. Activate opt-in sweep and confirm next sales day sweeps funds
  const plan = growth.activateSavingsPlan(db, { type: 'paytm_gold', dailyAmount: gp.suggestedDailyMin, consent: true });
  assert.strictEqual(plan.paused, false);
  const sim2 = growth.simulateSalesDay(db, 35);
  assert.strictEqual(sim2.entry.sweptToSavings, gp.suggestedDailyMin);
  assert.strictEqual(db.growth.savingsPlan.totalSaved, gp.suggestedDailyMin);

  // 7. Monthly projection math (illustrative, non-guaranteed)
  const prJar = growth.computeMonthlyProjection(200, 'emergency_jar');
  assert.strictEqual(prJar.monthlySaved, 6000);
  assert.strictEqual(prJar.months12.principal, 72000);
  assert.strictEqual(prJar.months12.estExtra, 0);
  assert.strictEqual(prJar.isGuaranteed, false);

  const prGold = growth.computeMonthlyProjection(200, 'paytm_gold');
  assert.strictEqual(prGold.monthlySaved, 6000);
  assert(prGold.months12.estExtra > 0, 'Gold illustrative 12m estimate > principal');
  assert.strictEqual(prGold.isGuaranteed, false);

  const prSip = growth.computeMonthlyProjection(200, 'liquid_sip');
  assert(prSip.months12.estExtra > prGold.months12.estExtra, 'SIP 10% illustrative > Gold 8% illustrative');
  assert.strictEqual(prSip.isGuaranteed, false);

  console.log('PASS: growth.js unit tests (loan-first, restock buffer, +10% lift, consent, cap, sweep, monthly projections)');
}

async function testApiAndGuardrails() {
  const srv = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  const base = 'http://127.0.0.1:' + srv.address().port;
  const req = async (p, m = 'GET', b, retries = 3) => {
    const r = await fetch(base + p, {
      method: m,
      headers: { 'content-type': 'application/json' },
      body: b ? JSON.stringify(b) : undefined,
    });
    const body = await r.json();
    if (r.status === 503 && retries > 0 && String(body.error || '').includes('429')) {
      const waitMatch = String(body.error).match(/try again in ([\d.]+)s/i);
      const ms = waitMatch ? Math.min(20000, Math.ceil(Number(waitMatch[1]) * 1000) + 1000) : 12000;
      await new Promise((res) => setTimeout(res, ms));
      return req(p, m, b, retries - 1);
    }
    return { status: r.status, body };
  };

  try {
    const st = await req('/api/state');
    assert.strictEqual(st.status, 200);
    assert.strictEqual(st.body.dues.length, 8);

    const added = await req('/api/dues', 'POST', { name: 'Kiran Joshi', amount: 1500, dueInDays: 5, lang: 'hi' });
    assert.strictEqual(added.status, 200);

    if (agent.hasKey()) {
      const rem = await req('/api/dues/d1/remind', 'POST');
      assert.strictEqual(rem.status, 200);
      assert(rem.body.message.includes('2000') || rem.body.message.includes('2,000'));

      const repPromise = await req('/api/dues/d1/reply', 'POST', { text: 'Friday ko de dungi' });
      assert.strictEqual(repPromise.status, 200);
      assert.strictEqual(repPromise.body.intent, 'promise');
      assert(/^\d{4}-\d{2}-\d{2}$/.test(repPromise.body.promiseDate), 'Resolved promiseDate format');

      const repDispute = await req('/api/dues/d2/reply', 'POST', { text: 'Mi ghetle nahi, chukich aahe' });
      assert.strictEqual(repDispute.status, 200);
      assert.strictEqual(repDispute.body.intent, 'dispute');

      // Disputed due must be blocked from further reminders (HTTP 409)
      const dispBlock = await req('/api/dues/d2/remind', 'POST');
      assert.strictEqual(dispBlock.status, 409);
      assert.strictEqual(dispBlock.body.guardrail, true);

      const repStop = await req('/api/dues/d3/reply', 'POST', { text: 'STOP' });
      assert.strictEqual(repStop.status, 200);
      assert.strictEqual(repStop.body.intent, 'opt_out');

      // Opted-out customer must be blocked (HTTP 409)
      const stopBlock = await req('/api/dues/d3/remind', 'POST');
      assert.strictEqual(stopBlock.status, 409);
      assert.strictEqual(stopBlock.body.guardrail, true);

      const cr = await req('/api/credit');
      assert.strictEqual(cr.status, 200);
      assert(cr.body.profile.aiAdjustmentPct >= -15 && cr.body.profile.aiAdjustmentPct <= 10);
      assert(cr.body.profile.limit <= cr.body.profile.cashFlowCap);
      assert(Array.isArray(cr.body.assessment.keyDrivers) && cr.body.assessment.keyDrivers.length > 0);
      assert(typeof cr.body.assessment.nbfcMemo === 'string' && cr.body.assessment.nbfcMemo.length > 0);

      const acc = await req('/api/credit/accept', 'POST', { amount: cr.body.profile.limit });
      assert.strictEqual(acc.status, 200);

      const payUpi = await req('/api/dues/d1/pay', 'POST', { mode: 'upi' });
      assert.strictEqual(payUpi.status, 200);
      assert.strictEqual(payUpi.body.split.toLoan, 1000);

      const payCash = await req('/api/dues/d4/pay', 'POST', { mode: 'cash' });
      assert.strictEqual(payCash.status, 200);
      assert.strictEqual(payCash.body.split.mode, 'cash');

      const recs = await req('/api/recommendations');
      assert.strictEqual(recs.status, 200);
      assert(Array.isArray(recs.body.recommendations) && recs.body.recommendations.length > 0 && recs.body.recommendations.length <= 3, 'Returns 1-3 AI product picks');
      const allowedIds = new Set(agent.PAYTM_PRODUCTS.map((p) => p.id));
      for (const r of recs.body.recommendations) {
        assert(allowedIds.has(r.id), 'AI only picks from allowed catalog: ' + r.id);
        assert(!recs.body.signals.hasActiveLoan || r.id !== 'merchant_loan', 'Does not pitch merchant_loan when loan is active');
      }
      assert.strictEqual(recs.body.signals.cashPayments, 1, 'Tracks cash payment signal');
      assert.strictEqual(recs.body.signals.upiPayments, 1, 'Tracks UPI payment signal');

      const firstPickId = recs.body.recommendations[0].id;
      const interestOk = await req('/api/recommendations/interest', 'POST', { productId: firstPickId });
      assert.strictEqual(interestOk.status, 200);
      assert(interestOk.body.interestedProducts.includes(firstPickId));

      const interestBad = await req('/api/recommendations/interest', 'POST', { productId: 'fake_product_xyz' });
      assert.strictEqual(interestBad.status, 400);

      // Growth Coach guardrails while loan is still active (409 blocked)
      const blockedSweep = await req('/api/growth/sweep', 'POST', { type: 'paytm_gold', dailyAmount: 100, consent: true });
      assert.strictEqual(blockedSweep.status, 409);
      assert.strictEqual(blockedSweep.body.guardrail, true);

      const stockRes = await req('/api/growth/stock', 'POST', { amount: 2000, note: 'Test maal' });
      assert.strictEqual(stockRes.status, 200);
      assert.strictEqual(stockRes.body.stockSpendTotal, 7000);

      const simRes = await req('/api/growth/simulate-day', 'POST', { boostPct: 35 });
      assert.strictEqual(simRes.status, 200);
      assert(simRes.body.entry.sales > simRes.body.entry.baselineDaily);

      const growthRes = await req('/api/growth');
      assert.strictEqual(growthRes.status, 200);
      assert(growthRes.body.advice && typeof growthRes.body.advice.message === 'string');
      assert(typeof growthRes.body.profile.monthlyExtraSales === 'number');
      assert(!growthRes.body.profile.safeToInvest || growthRes.body.advice.recommendedOption !== 'repay_loan');

      const notFoundRes = await req('/api/does-not-exist');
      assert.strictEqual(notFoundRes.status, 404);
      assert(String(notFoundRes.body.error || '').includes('API route not found'));
      if (growthRes.body.profile.loanActive) {
        assert.strictEqual(growthRes.body.advice.recommendedOption, 'repay_loan', 'AI cannot bypass loan-first rule');
      }

      const askRes = await req('/api/growth/ask', 'POST', { text: 'Abhi Gold sahi rahega ya pehle loan khatam karun?' });
      assert.strictEqual(askRes.status, 200);
      assert(askRes.body.message && typeof askRes.body.message.text === 'string');
      if (!askRes.body.profile.safeToInvest) {
        assert.strictEqual(askRes.body.message.safeAmountHint, 0, 'Coach cannot suggest non-zero sweep while blocked');
      }
      console.log('PASS: Live AI + API + guardrails + UPI/cash repayment + Paytm Picks + Growth Coach tests');
    } else {
      console.log('SKIP: Live LLM API checks (no API key configured)');
    }

    const rst = await req('/api/reset', 'POST');
    assert.strictEqual(rst.status, 200);
  } finally {
    srv.close();
  }
}

(async () => {
  testCreditUnitLogic();
  testGrowthUnitLogic();
  await testApiAndGuardrails();
  console.log('ALL TESTS PASSED');
})();
