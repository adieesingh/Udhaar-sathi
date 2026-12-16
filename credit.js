// Dues-backed credit: limit is decided from receivables quality + merchant cash flow.
// All numbers are illustrative for the prototype. A real offer comes from Paytm's licensed lending partner.

const AUTO_REPAY_PCT = 50; // % of each collected payment that settles the loan
const FEE_PCT = 1.5; // flat fee for up to 30 days (illustrative)

function customerReliability(db, customerId) {
  const h = db.history.filter((x) => x.customerId === customerId);
  if (!h.length) return 0.6;
  return h.filter((x) => x.onTime).length / h.length;
}

function creditProfile(db) {
  const m = db.merchant;
  const onTimeRate = db.history.filter((h) => h.onTime).length / db.history.length;

  const open = db.dues.filter((d) => d.status !== 'paid' && d.status !== 'disputed');
  const openAmount = open.reduce((s, d) => s + d.amount, 0);
  const expectedRecoverable = Math.round(
    open.reduce((s, d) => s + d.amount * customerReliability(db, d.customerId), 0)
  );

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
  const rawLimit = Math.min(expectedRecoverable * 0.6, m.monthlySales * 0.25);
  const outstanding = db.loan ? db.loan.outstanding : 0;
  let limit = eligible ? Math.floor(Math.max(0, rawLimit - outstanding) / 500) * 500 : 0;

  return {
    score,
    eligible,
    onTimeRate: Number(onTimeRate.toFixed(2)),
    openAmount,
    expectedRecoverable,
    monthlySales: m.monthlySales,
    limit,
    feePct: FEE_PCT,
    autoRepayPct: AUTO_REPAY_PCT,
    hasActiveLoan: !!(db.loan && db.loan.outstanding > 0),
  };
}

function takeLoan(db, amount) {
  const p = creditProfile(db);
  if (!p.eligible) throw new Error('Not eligible yet');
  if (db.loan && db.loan.outstanding > 0) throw new Error('Existing loan must be cleared first');
  if (!(amount >= 500) || amount > p.limit) throw new Error('Amount must be between 500 and ₹' + p.limit);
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

// Called when a customer payment is collected. Returns how the money was split.
function applyCollection(db, amount) {
  let toLoan = 0;
  if (db.loan && db.loan.outstanding > 0) {
    toLoan = Math.min(db.loan.outstanding, Math.round((amount * AUTO_REPAY_PCT) / 100));
    db.loan.outstanding -= toLoan;
    db.loan.repaid += toLoan;
  }
  const toMerchant = amount - toLoan;
  db.merchant.balance += toMerchant;
  return { toLoan, toMerchant };
}

module.exports = { creditProfile, takeLoan, applyCollection, customerReliability, AUTO_REPAY_PCT, FEE_PCT };
