const { iso, addDays } = require('./agent');

function seed() {
  const today = new Date();
  const customers = [
    { id: 'c1', name: 'Sita Devi', phone: '+91 98200 11111', lang: 'hi' },
    { id: 'c2', name: 'Mahesh Patil', phone: '+91 98200 22222', lang: 'mr' },
    { id: 'c3', name: 'Farhan Shaikh', phone: '+91 98200 33333', lang: 'hi' },
    { id: 'c4', name: 'Anita Sharma', phone: '+91 98200 44444', lang: 'en' },
    { id: 'c5', name: 'Ganesh Kadam', phone: '+91 98200 55555', lang: 'mr' },
    { id: 'c6', name: 'Rekha Yadav', phone: '+91 98200 66666', lang: 'hi' },
    { id: 'c7', name: 'Imran Qureshi', phone: '+91 98200 77777', lang: 'hi' },
    { id: 'c8', name: 'Pooja Nair', phone: '+91 98200 88888', lang: 'en' },
  ];

  // Past dues, used for repayment behaviour (onTime = paid by due date)
  const history = [
    ['c1', 1500, true], ['c1', 800, true], ['c1', 1200, false],
    ['c2', 2200, true], ['c2', 900, true], ['c2', 1600, true],
    ['c3', 3000, false], ['c3', 1100, true], ['c3', 700, false],
    ['c4', 2500, true], ['c4', 1800, true],
    ['c5', 1400, true], ['c5', 2000, false], ['c5', 600, true],
    ['c6', 900, true], ['c6', 1300, true],
    ['c7', 2600, false], ['c7', 1000, false],
    ['c8', 1700, true], ['c8', 2300, true],
  ].map(([customerId, amount, onTime]) => ({ customerId, amount, onTime }));

  const mk = (id, customerId, amount, dueOffset) => ({
    id,
    customerId,
    amount,
    dueDate: iso(addDays(today, dueOffset)),
    status: 'open', // open | promised | paid | disputed | opted_out
    promiseDate: null,
    reminders: [],
    messages: [],
    upiLink: `upi://pay?pa=rameshstore@paytm&pn=Ramesh%20General%20Store&am=${amount}&tn=Udhaar%20${id}`,
    paidAt: null,
  });

  const dues = [
    mk('d1', 'c1', 2000, -9),
    mk('d2', 'c2', 3500, -5),
    mk('d3', 'c3', 4200, -12),
    mk('d4', 'c4', 1800, 2),
    mk('d5', 'c5', 2600, -3),
    mk('d6', 'c6', 1500, 5),
    mk('d7', 'c7', 5200, -20),
    mk('d8', 'c8', 2300, -1),
  ];

  return {
    merchant: {
      name: 'Ramesh General Store',
      owner: 'Ramesh',
      city: 'Mumbai',
      monthlySales: 185000,
      activeDaysLast30: 28,
      balance: 12400,
    },
    settings: { demoMode: true },
    customers,
    history,
    dues,
    loan: null,
    events: [],
    recoveredTotal: 0,
    paymentModes: { upi: 0, cash: 0 },
    interestedProducts: [],
    growth: {
      restockBuffer: 8000,
      stockSpendTotal: 5000,
      dailyLogs: [
        { day: 1, date: iso(addDays(today, -3)), sales: 7950, baselineDaily: 6167, boostPct: 29, extraLift: 1783, toLoan: 0, sweptToSavings: 0, isPostLoan: true },
        { day: 2, date: iso(addDays(today, -2)), sales: 8400, baselineDaily: 6167, boostPct: 36, extraLift: 2233, toLoan: 0, sweptToSavings: 0, isPostLoan: true },
        { day: 3, date: iso(addDays(today, -1)), sales: 8625, baselineDaily: 6167, boostPct: 40, extraLift: 2458, toLoan: 0, sweptToSavings: 0, isPostLoan: true },
      ],
      savingsPlan: null,
      coachMessages: [],
    },
  };
}

module.exports = { seed };
