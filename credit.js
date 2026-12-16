// Dues-backed credit: limit is decided from receivables quality + merchant cash flow.
// All numbers are illustrative for the prototype. A real offer comes from Paytm's licensed lending partner.

const AUTO_REPAY_PCT = 50; // % of each collected payment that settles the loan
const FEE_PCT = 1.5; // flat fee for up to 30 days (illustrative)
const CASH_FLOW_CAP_PCT = 0.25; // anti-gaming anchor: limit cannot exceed 25% of verified monthly QR/sales
const RECEIVABLES_ADVANCE_PCT = 0.6; // up to 60% of risk-weighted recoverable udhaar

function customerReliability(db, customerId) {
  const h = db.history.filter((x) => x.customerId === customerId);
  if (!h.length) return 0.6;
  return h.filter((x) => x.onTime).length / h.length;
}

function roundTo500(n) {
  return Math.floor(Math.max(0, n) / 500) * 500;
}

function creditProfile(db) {
  const m = db.merchant;
  const onTimeRate = db.history.length
    ? db.history.filter((h) => h.onTime).length / db.history.length
    : 0.6;

  const open = db.dues.filter((d) => d.status !== 'paid' && d.status !== 'disputed');
  const openAmount = open.reduce((s, d) => s + d.amount, 0);
  const disputedAmount = db.dues.filter((d) => d.status === 'disputed').reduce((s, d) => s + d.amount, 0);
  const promisedAmount = db.dues.filter((d) => d.status === 'promised').reduce((s, d) => s + d.amount, 0);

  const expectedRecoverable = Math.round(
    open.reduce((s, d) => {
      const cust = db.customers.find((c) => c.id === d.customerId);
      const optOutFactor = cust && cust.optedOut ? 0.5 : 1;
      const promiseBoost = d.status === 'promised' ? 1.08 : 1;
      const weight = Math.min(0.98, customerReliability(db, d.customerId) * optOutFactor * promiseBoost);
      return s + d.amount * weight;
    }, 0)
  );

  // Concentration risk: share of open dues held by the single largest customer
  const byCustomer = {};
  for (const d of open) {
    byCustomer[d.customerId] = (byCustomer[d.customerId] || 0) + d.amount;
  }
  const maxCustOpen = Object.values(byCustomer).reduce((mx, v) => Math.max(mx, v), 0);
  const concentrationPct = openAmount > 0 ? Math.round((maxCustOpen / openAmount) * 100) : 0;

  const paidCount = db.dues.filter((d) => d.status === 'paid').length;
  const recoveryRate = db.dues.length ? paidCount / db.dues.length : 0;

  const score = Math.round(
    100 *
      (0.45 * onTimeRate +
        0.25 * Math.min(1, m.monthlySales / 200000) +
        0.15 * Math.min(1, m.activeDaysLast30 / 28) +
        0.15 * Math.min(1, recoveryRate * 2))
  );

  const eligible = score >= 55;
  const receivablesCap = Math.round(expectedRecoverable * RECEIVABLES_ADVANCE_PCT);
  const cashFlowCap = Math.round(m.monthlySales * CASH_FLOW_CAP_PCT);
  const rawLimit = Math.min(receivablesCap, cashFlowCap);
  const outstanding = db.loan ? db.loan.outstanding : 0;
  const baseLimit = eligible ? roundTo500(rawLimit - outstanding) : 0;
  const maxSafeLimit = eligible ? roundTo500(cashFlowCap - outstanding) : 0;

  return {
    score,
    eligible,
    onTimeRate: Number(onTimeRate.toFixed(2)),
    openAmount,
    promisedAmount,
    disputedAmount,
    expectedRecoverable,
    concentrationPct,
    monthlySales: m.monthlySales,
    receivablesCap,
    cashFlowCap,
    anchorConstraint: receivablesCap <= cashFlowCap ? 'receivables' : 'cash_flow_cap',
    baseLimit,
    maxSafeLimit,
    limit: baseLimit,
    aiAdjustmentPct: 0,
    aiAdjustmentAmount: 0,
    feePct: FEE_PCT,
    autoRepayPct: AUTO_REPAY_PCT,
    hasActiveLoan: !!(db.loan && db.loan.outstanding > 0),
  };
}

/**
 * Applies bounded AI qualitative risk adjustment on top of the deterministic baseline.
 * Never allows AI to exceed the verified QR/sales cash-flow anchor cap.
 */
function applyAiAdjustment(profile, assessment) {
  if (!profile.eligible) {
    return { ...profile, limit: 0, aiAdjustmentPct: 0, aiAdjustmentAmount: 0 };
  }
  const pct = Math.max(-15, Math.min(10, Math.round(Number(assessment?.adjustmentPct) || 0)));
  const adjusted = roundTo500(profile.baseLimit * (1 + pct / 100));
  const finalLimit = Math.min(profile.maxSafeLimit, adjusted);
  return {
    ...profile,
    limit: finalLimit,
    aiAdjustmentPct: pct,
    aiAdjustmentAmount: finalLimit - profile.baseLimit,
  };
}

function takeLoan(db, amount, effectiveLimit) {
  const p = creditProfile(db);
  if (!p.eligible) throw new Error('Not eligible yet');
  if (db.loan && db.loan.outstanding > 0) throw new Error('Existing loan must be cleared first');
  const allowedLimit =
    typeof effectiveLimit === 'number' && Number.isFinite(effectiveLimit)
      ? Math.min(p.maxSafeLimit, Math.max(0, effectiveLimit))
      : p.limit;
  if (!(amount >= 500) || amount > allowedLimit) {
    throw new Error('Amount must be between ₹500 and ₹' + allowedLimit);
  }
  const fee = Math.round((amount * FEE_PCT) / 100);
  db.loan = {
    principal: amount,
    fee,
    total: amount + fee,
    outstanding: amount + fee,
    repaid: 0,
    takenAt: new Date().toISOString(),
    partner: 'Licensed lending partner (NBFC) - mock',
  };
  db.merchant.balance += amount;
  return db.loan;
}

/**
 * Called when a customer payment is collected (UPI link or cash at counter).
 * UPI collections split 50/50 automatically on Paytm rails; cash collections
 * settle the 50% share from merchant balance / next QR settlement.
 */
function applyCollection(db, amount, mode = 'upi') {
  let toLoan = 0;
  let queuedForQrSettlement = 0;

  if (db.loan && db.loan.outstanding > 0) {
    const targetSplit = Math.min(db.loan.outstanding, Math.round((amount * AUTO_REPAY_PCT) / 100));
    if (mode === 'cash') {
      toLoan = Math.min(db.merchant.balance, targetSplit);
      db.merchant.balance -= toLoan;
      db.loan.outstanding -= toLoan;
      db.loan.repaid += toLoan;
      queuedForQrSettlement = targetSplit - toLoan;
    } else {
      toLoan = targetSplit;
      db.loan.outstanding -= toLoan;
      db.loan.repaid += toLoan;
    }
  }

  const toMerchant = mode === 'cash' ? amount : amount - toLoan;
  if (mode !== 'cash') {
    db.merchant.balance += toMerchant;
  }
  return { mode, toLoan, toMerchant, queuedForQrSettlement };
}

module.exports = {
  creditProfile,
  applyAiAdjustment,
  takeLoan,
  applyCollection,
  customerReliability,
  AUTO_REPAY_PCT,
  FEE_PCT,
};
