const assert = require('assert');
const credit = require('./credit');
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
  console.log('PASS: credit.js unit tests (25% anti-gaming cap, bounded AI adjustment, UPI & cash splits)');
}

async function testApiAndGuardrails() {
  const srv = await new Promise((res) => { const s = app.listen(0, () => res(s)); });
  const base = 'http://127.0.0.1:' + srv.address().port;
  const req = async (p, m = 'GET', b) => {
    const r = await fetch(base + p, {
      method: m,
      headers: { 'content-type': 'application/json' },
      body: b ? JSON.stringify(b) : undefined,
    });
    return { status: r.status, body: await r.json() };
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
      console.log('PASS: Live AI + API + guardrails + UPI/cash repayment tests');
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
  await testApiAndGuardrails();
  console.log('ALL TESTS PASSED');
})();
