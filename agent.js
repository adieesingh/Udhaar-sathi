// AI agent for Udhaar Saathi.
// Provider order: Groq (GROQ_API_KEY in .env) -> Claude (ANTHROPIC_API_KEY). AI is required unless ALLOW_FALLBACK=1.

// Load keys from .env (Node 20.12+ built-in, no extra package)
try { process.loadEnvFile(require('path').join(__dirname, '.env')); } catch (e) { /* no .env file, use real env vars */ }

const ALLOW_FALLBACK = process.env.ALLOW_FALLBACK === '1';
const GROQ_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
const CLAUDE_KEY = process.env.ANTHROPIC_API_KEY;
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';

const PROVIDER = GROQ_KEY ? 'groq' : CLAUDE_KEY ? 'claude' : null;
const KEY = PROVIDER; // truthy when an LLM is configured
const ENGINE = PROVIDER === 'groq' ? 'groq:' + GROQ_MODEL : PROVIDER === 'claude' ? 'claude' : 'rules';

const LANG_NAME = { hi: 'Hindi (Hinglish in Roman script)', mr: 'Marathi (Roman script)', en: 'English' };

// By default AI is REQUIRED: no silent rule-based fallback. Set ALLOW_FALLBACK=1 only as an offline backup.
function requireFallback(err) {
  if (ALLOW_FALLBACK) return;
  throw new Error(err ? 'AI call failed: ' + err.message : 'AI is not configured. Add GROQ_API_KEY to the .env file and restart.');
}

async function callLLM(system, user, maxTokens = 400) {
  if (PROVIDER === 'groq') {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + GROQ_KEY },
      body: JSON.stringify({
        model: GROQ_MODEL,
        max_tokens: maxTokens,
        temperature: 0.3,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error('Groq API ' + res.status + ' ' + (await res.text()).slice(0, 200));
    const data = await res.json();
    const raw = (data.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return raw;
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': CLAUDE_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
  });
  if (!res.ok) throw new Error('Claude API ' + res.status);
  const data = await res.json();
  return (data.content || []).map((c) => c.text || '').join('').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function parseJSON(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('no json');
  return JSON.parse(m[0]);
}

const iso = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

// ---------- Reminder generation ----------

const TEMPLATES = {
  hi: (c, m, a, link, n) =>
    n === 0
      ? `Namaste ${c}ji, ${m} se message hai. Aapke ₹${a} baaki hain. Jab convenient ho, is link se UPI se de sakte hain: ${link}\nAgar abhi nahi de sakte to bata dijiye kab tak de payenge. (Band karne ke liye STOP likhein)`
      : `Namaste ${c}ji, ${m} ki taraf se ek chhota sa yaad dilana: ₹${a} abhi baaki hain. Payment link: ${link}\nKoi dikkat ho to bata dijiye. (Band karne ke liye STOP likhein)`,
  mr: (c, m, a, link, n) =>
    n === 0
      ? `Namaskar ${c}, ${m} kadun message. Tumche ₹${a} baaki aahet. Suvidha asel tevha ya link ne UPI ne dya: ${link}\nAtta shakya nasel tar kevha deu shakal te sanga. (Thambvayla STOP lihaa)`
      : `Namaskar ${c}, ${m} kadun halka reminder: ₹${a} ajun baaki aahet. Link: ${link}\nKaahi adchan asel tar sanga. (Thambvayla STOP lihaa)`,
  en: (c, m, a, link, n) =>
    n === 0
      ? `Hello ${c}, this is ${m}. You have ₹${a} pending. You can pay anytime via UPI here: ${link}\nIf you can't pay now, let me know when you can. (Reply STOP to opt out)`
      : `Hello ${c}, a gentle reminder from ${m}: ₹${a} is still pending. Pay here: ${link}\nTell me if there's any issue. (Reply STOP to opt out)`,
};

async function generateReminder({ customer, merchant, due, reminderCount }) {
  const link = due.upiLink;
  const fallback = () =>
    (TEMPLATES[customer.lang] || TEMPLATES.en)(customer.name.split(' ')[0], merchant.name, due.amount, link, reminderCount);
  if (!KEY) { requireFallback(); return { text: fallback(), engine: 'rules' }; }
  try {
    const sys =
      'You write short WhatsApp payment reminders for a small shop owner in India. ' +
      'Rules: polite and friendly, never threatening or shaming, no mention of legal action, 2-3 short sentences, ' +
      'include the exact amount and the UPI link, invite the customer to say when they can pay if they cannot pay now, ' +
      'end with "(Reply STOP to opt out)" translated naturally. Output only the message text.';
    const usr =
      `Language: ${LANG_NAME[customer.lang] || 'English'}\nCustomer: ${customer.name}\nShop: ${merchant.name}\n` +
      `Amount: ₹${due.amount}\nUPI link: ${link}\nReminder number: ${reminderCount + 1} (${reminderCount === 0 ? 'first, very soft' : 'follow-up, still soft'})`;
    const text = await callLLM(sys, usr, 300);
    return { text, engine: ENGINE };
  } catch (e) {
    requireFallback(e);
    return { text: fallback(), engine: 'rules (api error)' };
  }
}

// ---------- Reply understanding ----------

const WEEKDAYS = [
  { n: 0, k: ['sunday', 'sun', 'ravivar', 'itwar', 'itvar'] },
  { n: 1, k: ['monday', 'mon', 'somvar', 'somwar', 'somvaar'] },
  { n: 2, k: ['tuesday', 'tue', 'mangalvar', 'mangalwar', 'mangalvaar'] },
  { n: 3, k: ['wednesday', 'wed', 'budhvar', 'budhwar', 'budhvaar'] },
  { n: 4, k: ['thursday', 'thu', 'guruvar', 'guruwar', 'veervar', 'brihaspativar'] },
  { n: 5, k: ['friday', 'fri', 'shukravar', 'shukrawar', 'shukravaar'] },
  { n: 6, k: ['saturday', 'sat', 'shanivar', 'shaniwar', 'shanivaar'] },
];

function ruleParseDate(t, today) {
  const s = ' ' + t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ') + ' ';
  if (/\s(aaj|today|ata)\s/.test(s)) return iso(today);
  if (/\s(parso|parson|day after tomorrow)\s/.test(s)) return iso(addDays(today, 2));
  if (/\s(kal|tomorrow|udya)\s/.test(s)) return iso(addDays(today, 1));
  if (/\s(agle hafte|next week|pudhchya athvadyat|agle week)\s/.test(s)) return iso(addDays(today, 7));
  const inDays = s.match(/\s(\d{1,2})\s*(din|days|day|divas)\s/);
  if (inDays) return iso(addDays(today, parseInt(inDays[1], 10)));
  const tarikh = s.match(/\s(\d{1,2})\s*(tarikh|tareekh|date|ko)\s/);
  if (tarikh) {
    const day = parseInt(tarikh[1], 10);
    if (day >= 1 && day <= 31) {
      let d = new Date(today.getFullYear(), today.getMonth(), day);
      if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, day);
      return iso(d);
    }
  }
  for (const w of WEEKDAYS) {
    if (w.k.some((k) => s.includes(' ' + k + ' '))) {
      let diff = (w.n - today.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      return iso(addDays(today, diff));
    }
  }
  return null;
}

function ruleInterpret(text, today) {
  const t = text.toLowerCase();
  const s = ' ' + t.replace(/[^a-z0-9\s]/g, ' ') + ' ';
  if (/\b(stop|unsubscribe)\b|mat bhejo|band karo|nako pathvu|message mat/.test(t)) return { intent: 'opt_out', promiseDate: null };
  if (/galat|maine nahi liya|nahi liya|wrong|not mine|chukich|mi ghetle nahi|kitna bola|jyada hai/.test(t)) return { intent: 'dispute', promiseDate: null };
  if (/kar diya|bhej diya|de diya|paid|done|transferred|kela aahe|pathvle|diye|bhar diya/.test(t)) return { intent: 'claims_paid', promiseDate: null };
  const date = ruleParseDate(text, today);
  if (date) return { intent: 'promise', promiseDate: date };
  if (/dunga|dungi|de dunga|de dungi|denge|dena hai|dein|will pay|deto|deteel|pay karunga|pay karungi/.test(s)) {
    return { intent: 'promise', promiseDate: iso(addDays(today, 3)) };
  }
  if (/nahi de|paisa nahi|abhi nahi|can't pay|cannot pay|problem|mushkil|tight|nahi hai/.test(t)) return { intent: 'cannot_pay', promiseDate: null };
  return { intent: 'unclear', promiseDate: null };
}

const REPLIES = {
  promise: {
    hi: (c, d, a) => `Theek hai ${c}ji, dhanyavaad! Main ${d} ko ₹${a} ke liye dobara yaad dila doonga.`,
    mr: (c, d, a) => `Thik aahe ${c}, dhanyavad! Mi ${d} la ₹${a} sathi punha aathvan karun deen.`,
    en: (c, d, a) => `Thank you ${c}! I'll check in again on ${d} about the ₹${a}.`,
  },
  claims_paid: {
    hi: (c) => `Dhanyavaad ${c}ji! Dukaan wale bhaiya payment check karke confirm kar denge.`,
    mr: (c) => `Dhanyavad ${c}! Dukandaar payment tapasun confirm karteel.`,
    en: (c) => `Thanks ${c}! The shop owner will verify the payment and confirm.`,
  },
  dispute: {
    hi: (c) => `Samajh gaya ${c}ji, koi baat nahi. Maine ye dukaan wale bhaiya ko bata diya hai, wo aapse directly baat karenge. Tab tak koi reminder nahi aayega.`,
    mr: (c) => `Samajle ${c}, kaahi harkat nahi. Mi dukandaaranna kalavle aahe, te tumchyashi thet bolteel. Toparyant reminder yenar nahi.`,
    en: (c) => `Understood ${c}, no problem. I've told the shop owner and they'll speak to you directly. No more reminders until then.`,
  },
  cannot_pay: {
    hi: (c) => `Koi baat nahi ${c}ji. Aap bas bata dijiye kab tak de payenge, ya thoda-thoda karke bhi de sakte hain.`,
    mr: (c) => `Kaahi harkat nahi ${c}. Kevha deu shakal te sanga, kinva thode thode karun dya.`,
    en: (c) => `No worries ${c}. Just tell me when you can pay, or you can pay in small parts.`,
  },
  unclear: {
    hi: (c) => `${c}ji, mujhe theek se samajh nahi aaya. Kya aap bata sakte hain kab tak payment kar payenge?`,
    mr: (c) => `${c}, mala neet samajle nahi. Tumhi kevha payment karu shakal te sangu shakta ka?`,
    en: (c) => `${c}, I didn't quite get that. Could you tell me when you'll be able to pay?`,
  },
  opt_out: {
    hi: (c) => `Theek hai ${c}ji, ab aapko reminder nahi aayega. Dhanyavaad.`,
    mr: (c) => `Thik aahe ${c}, ata reminder yenar nahi. Dhanyavad.`,
    en: (c) => `Okay ${c}, you won't receive any more reminders. Thank you.`,
  },
};

async function interpretReply({ customer, due, text, today }) {
  const first = customer.name.split(' ')[0];
  const buildReply = (r) => {
    const set = REPLIES[r.intent] || REPLIES.unclear;
    const fn = set[customer.lang] || set.en;
    return fn(first, r.promiseDate, due.amount);
  };

  if (!KEY) {
    requireFallback();
    const r = ruleInterpret(text, today);
    return { ...r, reply: buildReply(r), engine: 'rules' };
  }
  try {
    const sys =
      'You are a collections assistant for a small Indian shop. A customer replied to a payment reminder. ' +
      'Classify the reply and respond. Return ONLY JSON: ' +
      '{"intent": "promise|claims_paid|dispute|cannot_pay|opt_out|unclear", "promiseDate": "YYYY-MM-DD or null", ' +
      '"reply": "short polite reply in the customer\'s language (Roman script)", "note": "one-line summary for the shopkeeper"}. ' +
      'Rules: resolve relative dates (kal, parso, Friday, agle hafte) using today\'s date. If the customer disputes the amount ' +
      'or says they never took goods, intent is dispute and you must not pressure them. If they ask to stop, intent is opt_out. ' +
      'Never threaten, shame, or mention legal action.';
    const usr =
      `Today: ${iso(today)} (${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][today.getDay()]})\n` +
      `Customer: ${customer.name}, language: ${LANG_NAME[customer.lang] || 'English'}\nAmount due: ₹${due.amount}\n` +
      `Customer reply: ${text}`;
    const out = parseJSON(await callLLM(sys, usr, 400));
    const valid = ['promise', 'claims_paid', 'dispute', 'cannot_pay', 'opt_out', 'unclear'];
    if (!valid.includes(out.intent)) throw new Error('bad intent');
    const pd = out.promiseDate && /^\d{4}-\d{2}-\d{2}$/.test(out.promiseDate) ? out.promiseDate : null;
    return { intent: out.intent, promiseDate: pd, reply: out.reply || buildReply({ intent: out.intent, promiseDate: pd }), note: out.note, engine: ENGINE };
  } catch (e) {
    requireFallback(e);
    const r = ruleInterpret(text, today);
    return { ...r, reply: buildReply(r), engine: 'rules (api error)' };
  }
}

// ---------- Credit assessment & explanation ----------

function ruleAssessCredit(profile, merchant, duesSummary = []) {
  const disputed = duesSummary.filter((d) => d.status === 'disputed');
  const promised = duesSummary.filter((d) => d.status === 'promised');
  const optedOut = duesSummary.filter((d) => d.optedOut);
  let adjustmentPct = 0;
  if (promised.length > 0 && disputed.length === 0 && optedOut.length === 0) adjustmentPct = 5;
  if (disputed.length > 0 || optedOut.length > 0) adjustmentPct = -5 * Math.min(2, disputed.length + optedOut.length);
  if (profile.concentrationPct > 40) adjustmentPct -= 5;
  adjustmentPct = Math.max(-15, Math.min(10, adjustmentPct));
  const riskTier = adjustmentPct <= -5 || profile.score < 65 ? 'medium' : 'low';
  const drivers = [
    `On-time repayment history is ${Math.round(profile.onTimeRate * 100)}% across past dues.`,
    promised.length
      ? `${promised.length} customer(s) gave verified promise-to-pay dates (${promised.map((p) => p.customer).join(', ')}).`
      : 'No active promise-to-pay commitments recorded yet.',
    disputed.length || optedOut.length
      ? `${disputed.length} disputed and ${optedOut.length} opted-out account(s) excluded/haircut from collateral.`
      : `Verified monthly QR/sales ₹${merchant.monthlySales.toLocaleString('en-IN')} anchors the anti-gaming cap.`,
  ];
  const merchantExplanation = !profile.eligible
    ? `Abhi credit offer ke liye profile thodi kamzor hai (score ${profile.score}/100). Jaise-jaise aapke customers time pe payment karenge, score badhega aur offer unlock hoga.`
    : `${merchant.owner}ji, aapke customers ka ₹${profile.openAmount.toLocaleString('en-IN')} baaki hai aur ${Math.round(profile.onTimeRate * 100)}% payments time pe aaye hain. Isi ke aadhar par aap abhi working capital le sakte hain. Customers se paisa aate hi ${profile.autoRepayPct}% hissa apne aap loan mein jayega, alag EMI nahi.`;
  const nbfcMemo = `Score ${profile.score}/100; receivables cap ₹${profile.receivablesCap.toLocaleString('en-IN')} vs QR cash-flow cap ₹${profile.cashFlowCap.toLocaleString('en-IN')}. Qualitative adjustment ${adjustmentPct >= 0 ? '+' : ''}${adjustmentPct}% based on live chat intent signals.`;
  return { riskTier, adjustmentPct, keyDrivers: drivers, merchantExplanation, nbfcMemo };
}

/**
 * Uses the LLM to evaluate live customer conversation/promise/dispute signals
 * alongside quantitative cash-flow and receivables metrics.
 */
async function assessCredit({ profile, merchant, duesSummary }) {
  if (!KEY) {
    requireFallback();
    return { ...ruleAssessCredit(profile, merchant, duesSummary), engine: 'rules' };
  }
  try {
    const sys =
      'You are an AI credit underwriting copilot for Paytm lending partners evaluating a small Indian kirana merchant. ' +
      'You receive quantitative metrics plus live customer WhatsApp/collections conversation signals (promises, disputes, opt-outs, overdue days). ' +
      'Return ONLY valid JSON: ' +
      '{"riskTier": "low|medium|high", "adjustmentPct": integer between -15 and 10, ' +
      '"keyDrivers": ["3 short factual bullets citing real customer names/numbers from input"], ' +
      '"merchantExplanation": "3 short factual sentences in simple Hinglish (Roman script) explaining why the offer is unlocked from receivables & cash flow, and that 50% of customer collections auto-repay it (do not state a specific rupee loan limit number here, as the card shows the exact rounded figure)", ' +
      '"nbfcMemo": "1-2 concise English sentences for the licensed NBFC credit file explaining the qualitative adjustment and anti-gaming anchor"}. ' +
      'Rules: Positive promise-to-pay dates improve confidence (+5 to +10). Disputes, opted-out customers, or heavy single-customer concentration reduce confidence (-5 to -15). ' +
      'Never invent numbers or promise approval beyond the given caps.';
    const usr = JSON.stringify({
      merchant: { owner: merchant.owner, city: merchant.city, monthlySales: merchant.monthlySales, activeDaysLast30: merchant.activeDaysLast30 },
      profile,
      duesSignals: duesSummary,
    });
    const out = parseJSON(await callLLM(sys, usr, 550));
    const validTiers = ['low', 'medium', 'high'];
    const riskTier = validTiers.includes(out.riskTier) ? out.riskTier : 'medium';
    const rawAdj = Number(out.adjustmentPct);
    const adjustmentPct = Number.isFinite(rawAdj) ? Math.max(-15, Math.min(10, Math.round(rawAdj))) : 0;
    const keyDrivers = Array.isArray(out.keyDrivers) && out.keyDrivers.length ? out.keyDrivers.slice(0, 3).map(String) : ruleAssessCredit(profile, merchant, duesSummary).keyDrivers;
    const merchantExplanation = String(out.merchantExplanation || '').trim() || ruleAssessCredit(profile, merchant, duesSummary).merchantExplanation;
    const nbfcMemo = String(out.nbfcMemo || '').trim() || ruleAssessCredit(profile, merchant, duesSummary).nbfcMemo;
    return { riskTier, adjustmentPct, keyDrivers, merchantExplanation, nbfcMemo, engine: ENGINE };
  } catch (e) {
    requireFallback(e);
    return { ...ruleAssessCredit(profile, merchant, duesSummary), engine: 'rules (api error)' };
  }
}

async function explainCredit(profile, merchant) {
  const res = await assessCredit({ profile, merchant, duesSummary: [] });
  return { text: res.merchantExplanation, engine: res.engine };
}

// ---------- AI Paytm product recommendations ----------

const PAYTM_PRODUCTS = [
  {
    id: 'soundbox',
    name: 'Paytm Soundbox (4G)',
    category: 'Payments',
    tagline: 'Instant voice alerts in Hindi/Marathi/English for every UPI payment.',
    ctaLabel: 'Request Soundbox',
    partnerNote: 'Subscription hardware (illustrative demo).',
  },
  {
    id: 'qr_standee',
    name: 'Paytm All-in-One UPI QR',
    category: 'Payments',
    tagline: 'Accept any UPI app on one QR with automatic settlement tracking.',
    ctaLabel: 'Activate QR Standee',
    partnerNote: 'Zero-setup merchant QR (illustrative demo).',
  },
  {
    id: 'merchant_loan',
    name: 'Paytm Working Capital',
    category: 'Credit',
    tagline: 'Dues-backed loan that auto-repays from collections with no separate EMI.',
    ctaLabel: 'Check Credit Offer',
    partnerNote: 'Offered via Paytm licensed NBFC partner (illustrative).',
  },
  {
    id: 'edc_pos',
    name: 'Paytm Card Machine (POS)',
    category: 'Payments',
    tagline: 'Accept debit/credit cards & EMI alongside UPI for bigger tickets.',
    ctaLabel: 'Request POS Demo',
    partnerNote: 'For higher monthly sales merchants (illustrative).',
  },
  {
    id: 'business_app',
    name: 'Paytm for Business Ledger',
    category: 'Tools',
    tagline: 'Daily settlement summaries, GST-ready records & instant payment links.',
    ctaLabel: 'Enable Smart Reports',
    partnerNote: 'Included inside merchant app (illustrative).',
  },
  {
    id: 'shop_insurance',
    name: 'Paytm Shop Protection',
    category: 'Insurance',
    tagline: 'Cover stock and shop risks like fire, theft or sudden disruption.',
    ctaLabel: 'View Coverage',
    partnerNote: 'Offered via licensed insurer partner (illustrative).',
  },
  {
    id: 'savings_sweep',
    name: 'Digital Gold Savings Sweep',
    category: 'Savings',
    tagline: 'Auto-save a small part of recovered udhaar once loans are cleared.',
    ctaLabel: 'Explore Savings',
    partnerNote: 'Market-linked / illustrative demo only.',
  },
];

function ruleRecommendPaytmProducts({ merchant, profile, signals }) {
  const picks = [];
  if (!signals.hasActiveLoan && profile.eligible && profile.limit >= 500) {
    picks.push({
      id: 'merchant_loan',
      matchScore: 95,
      badge: 'Best Fit',
      headline: `₹${profile.limit.toLocaleString('en-IN')} working capital ready`,
      reason: `Aapka ₹${signals.openAmount.toLocaleString('en-IN')} udhaar baaki hai aur credit score ${profile.score}/100 hai — bina alag EMI ke auto-repay loan aapke stock ke liye sahi rahega.`,
      impact: '50% of collections auto-repay loan',
    });
  }
  if (signals.cashPayments > signals.upiPayments || signals.overdueAmount > 0) {
    picks.push({
      id: 'soundbox',
      matchScore: 90,
      badge: 'Daily Hook',
      headline: 'Cash & UPI dono par turant voice alert',
      reason: `Aapke ${signals.cashPayments} cash vs ${signals.upiPayments} UPI logs aur ₹${signals.overdueAmount.toLocaleString('en-IN')} overdue dues hain — Soundbox se counter pe instant confirmation aur digital trail banta hai.`,
      impact: 'Faster reconciliation & fewer missed payments',
    });
  }
  if (merchant.monthlySales >= 150000) {
    picks.push({
      id: 'edc_pos',
      matchScore: 84,
      badge: 'Grow Sales',
      headline: 'High-value customers ke liye Card + EMI',
      reason: `Aapki monthly sales ₹${merchant.monthlySales.toLocaleString('en-IN')} hai — Card Machine se bade orders cash ya udhaar ke bina turant settle honge.`,
      impact: 'Lower udhaar dependency on large bills',
    });
  }
  if (picks.length < 3) {
    picks.push({
      id: 'qr_standee',
      matchScore: 82,
      badge: 'Essential',
      headline: 'Ek QR se saare UPI apps accept karein',
      reason: `${signals.openCount} open dues ke liye har reminder mein UPI QR link bhejkar recovery fast kar sakte hain.`,
      impact: 'Stronger verified QR cash-flow trail',
    });
  }
  if (picks.length < 3) {
    picks.push({
      id: 'shop_insurance',
      matchScore: 76,
      badge: 'Protect',
      headline: 'Shop stock aur cash flow ko secure rakhein',
      reason: `₹${merchant.monthlySales.toLocaleString('en-IN')}/month business ke liye simple shop protection unexpected nuksaan se bachata hai.`,
      impact: 'Peace of mind for inventory & store',
    });
  }
  const seen = new Set();
  const top = picks.filter((p) => !seen.has(p.id) && seen.add(p.id)).slice(0, 3).map((p) => ({
    ...p,
    product: PAYTM_PRODUCTS.find((x) => x.id === p.id),
  }));
  return {
    summary: `${merchant.owner}ji ke ₹${merchant.monthlySales.toLocaleString('en-IN')}/month business aur live udhaar data ke hisaab se yeh top 3 Paytm products best fit hain.`,
    recommendations: top,
  };
}

/**
 * Uses the LLM to pick and explain the top 3 Paytm ecosystem products
 * tailored strictly to the merchant's live business and udhaar signals.
 */
async function recommendPaytmProducts({ merchant, profile, signals }) {
  if (!KEY) {
    requireFallback();
    return { ...ruleRecommendPaytmProducts({ merchant, profile, signals }), engine: 'rules' };
  }
  const catalogForPrompt = PAYTM_PRODUCTS.map(({ id, name, category, tagline }) => ({ id, name, category, tagline }));
  try {
    const sys =
      'You are an AI merchant advisor inside Paytm Udhaar Saathi. ' +
      'Your job is to recommend the top 3 most relevant Paytm ecosystem products for this specific Indian kirana shop based ONLY on the allowed catalog and the merchant data provided. ' +
      'Return ONLY valid JSON: ' +
      '{"summary": "1 short polite Hinglish sentence (Roman script) explaining why these picks fit the shop right now", ' +
      '"recommendations": [{"id": "exact catalog id", "matchScore": integer 60-98, "badge": "2 words max e.g. Best Fit", ' +
      '"headline": "short punchy title in English or Hinglish (max 8 words)", ' +
      '"reason": "1-2 short factual Hinglish sentences (Roman script) citing real numbers from input", ' +
      '"impact": "short 4-7 word concrete benefit"}]}. ' +
      'Rules: Choose strictly 3 UNIQUE ids from the allowed catalog. Never invent products, prices, interest rates, or guaranteed approvals. ' +
      'If the merchant has an active loan, do NOT recommend merchant_loan. If cashPayments > 0, prioritize soundbox or qr_standee. ' +
      'If disputes > 0, suggest business_app for cleaner digital records. If monthlySales >= 150000, consider edc_pos or shop_insurance. ' +
      'Keep tone helpful and consultative, never pushy or spammy.';
    const usr = JSON.stringify({
      catalog: catalogForPrompt,
      merchant: { name: merchant.name, owner: merchant.owner, city: merchant.city, monthlySales: merchant.monthlySales, activeDaysLast30: merchant.activeDaysLast30 },
      credit: { score: profile.score, eligible: profile.eligible, limit: profile.limit, onTimeRate: profile.onTimeRate },
      signals,
    });
    const out = parseJSON(await callLLM(sys, usr, 700));
    const allowed = new Map(PAYTM_PRODUCTS.map((p) => [p.id, p]));
    const seen = new Set();
    const cleaned = [];
    for (const item of Array.isArray(out.recommendations) ? out.recommendations : []) {
      const prod = allowed.get(item?.id);
      if (!prod || seen.has(prod.id)) continue;
      if (signals.hasActiveLoan && prod.id === 'merchant_loan') continue;
      seen.add(prod.id);
      const rawScore = Number(item.matchScore);
      cleaned.push({
        id: prod.id,
        matchScore: Number.isFinite(rawScore) ? Math.max(60, Math.min(98, Math.round(rawScore))) : 80,
        badge: String(item.badge || 'Top Pick').slice(0, 20),
        headline: String(item.headline || prod.name).slice(0, 70),
        reason: String(item.reason || prod.tagline).slice(0, 240),
        impact: String(item.impact || prod.tagline).slice(0, 80),
        product: prod,
      });
      if (cleaned.length >= 3) break;
    }
    if (cleaned.length === 0) throw new Error('no valid catalog recommendations');
    const summary = String(out.summary || '').trim() || `${merchant.owner}ji ki shop ke live data ke hisaab se best Paytm products.`;
    return { summary, recommendations: cleaned, engine: ENGINE };
  } catch (e) {
    requireFallback(e);
    return { ...ruleRecommendPaytmProducts({ merchant, profile, signals }), engine: 'rules (api error)' };
  }
}

// ---------- AI post-loan growth & surplus coach ----------

const NON_ADVISORY_DISCLAIMER = 'Cash-flow habit guidance only (not SEBI investment advice). Gold/SIP returns are market-linked, not guaranteed.';

function ruleGenerateGrowthPlan({ merchant, growthProfile }) {
  const gp = growthProfile;
  if (gp.stage === 'loan_first') {
    return {
      headline: 'Pehle loan clear karein, phir bachat',
      message: `${merchant.owner}ji, aapka ₹${gp.loanOutstanding.toLocaleString('en-IN')} loan abhi active hai. Extra QR sales ko pehle loan jaldi khatam karne mein lagayein, taaki fee ka bhoj na rahe.`,
      recommendedOption: 'repay_loan',
      why: 'Deterministic loan-first waterfall blocks Gold/SIP until active loan is ₹0.',
      disclaimer: NON_ADVISORY_DISCLAIMER,
    };
  }
  if (gp.stage === 'build_buffer') {
    return {
      headline: 'Agle maal ke liye cash buffer banayein',
      message: `${merchant.owner}ji, abhi aapka balance ₹${gp.balance.toLocaleString('en-IN')} hai, jo ₹${gp.restockBuffer.toLocaleString('en-IN')} restock buffer se kam hai. Abhi Gold/SIP ke bajay paisa liquid rakhein.`,
      recommendedOption: 'keep_liquid',
      why: 'Minimum restock buffer protects next wholesale inventory cycle.',
      disclaimer: NON_ADVISORY_DISCLAIMER,
    };
  }
  if (gp.stage === 'awaiting_growth') {
    return {
      headline: 'Daily QR growth ka intezaar hai',
      message: `${merchant.owner}ji, abhi baseline ₹${gp.baselineDaily.toLocaleString('en-IN')}/day ke upar +10% verified QR lift record nahi hua hai. Jaise hi sales grow hongi, AI safe daily surplus batayega.`,
      recommendedOption: 'grow_sales',
      why: 'Surplus sweep only unlocks after verified post-loan daily QR sales lift >= 10%.',
      disclaimer: NON_ADVISORY_DISCLAIMER,
    };
  }
  const goldLine = gp.goldGoal
    ? ` Agar roz ₹${gp.suggestedDailyMin} save karein to lagbhag ${gp.goldGoal.daysAtMin} din mein 1 gm Paytm Gold (illustrative ₹${gp.goldGoal.pricePerGm.toLocaleString('en-IN')}/gm) le sakte hain.`
    : '';
  const sipLine = gp.sipExample
    ? ` Paytm SIP mein ${gp.sipExample.days} din (₹${gp.sipExample.invested.toLocaleString('en-IN')} invested) par lagbhag ₹${gp.sipExample.estTotal.toLocaleString('en-IN')} mil sakta hai (illustrative, not guaranteed).`
    : '';
  return {
    headline: gp.goldGoal ? `1 gm Paytm Gold in ${gp.goldGoal.daysAtMax}–${gp.goldGoal.daysAtMin} din` : `₹${gp.suggestedDailyMin}–₹${gp.suggestedDailyMax}/day safe surplus ready`,
    message: `${merchant.owner}ji, aapki daily QR sale ₹${gp.baselineDaily.toLocaleString('en-IN')} se badhkar ₹${gp.recentAvgDaily.toLocaleString('en-IN')} (+${gp.growthPct}%) ho gayi hai!${goldLine}${sipLine}`,
    recommendedOption: 'paytm_gold',
    why: 'Loan is ₹0, restock buffer is met, and sweep is strictly capped at 10-20% of extra daily lift.',
    disclaimer: NON_ADVISORY_DISCLAIMER,
  };
}

/**
 * Generates an AI Hinglish cash-flow surplus plan grounded strictly in the
 * deterministic waterfall profile. Cannot override loan-first or buffer rules.
 */
async function generateGrowthPlan({ merchant, growthProfile, signals }) {
  if (!KEY) {
    requireFallback();
    return { ...ruleGenerateGrowthPlan({ merchant, growthProfile }), engine: 'rules' };
  }
  const gp = growthProfile;
  try {
    const sys =
      'You are an AI Cash-Flow Habit Coach inside Paytm Udhaar Saathi for a small Indian kirana shop. ' +
      'Explain the merchant\'s post-loan daily QR sales growth and whether it is safe to save a small surplus into Paytm Gold, Liquid SIP, or Emergency Jar. ' +
      'Return ONLY valid JSON: ' +
      '{"headline": "max 8 words in Hinglish/English", ' +
      '"message": "2 short polite Hinglish sentences (Roman script) citing exact numbers from input", ' +
      '"recommendedOption": "repay_loan|keep_liquid|grow_sales|paytm_gold|liquid_sip|emergency_jar", ' +
      '"why": "1 concise sentence explaining the priority rule", ' +
      '"disclaimer": "short non-advisory note"}. ' +
      'STRICT RULES: Never promise guaranteed returns or name specific mutual fund schemes. ' +
      'If safeToInvest is false, you MUST set recommendedOption to match recommendedAction (repay_loan, keep_liquid, or grow_sales) and MUST NOT encourage Gold or SIP yet. ' +
      'If safeToInvest is true, recommend ONLY a conservative amount within suggestedDailyMin to suggestedDailyMax (10-20% of extra daily lift). ' +
      'When goldGoal is present, mention how many days it takes to reach 1 gm Paytm Gold (daysAtMin/daysAtMax) and label the gold rate as illustrative. When sipExample is present, you may also briefly cite the 365-day SIP illustrative total (invested -> estTotal, clearly labeled not guaranteed).';
    const usr = JSON.stringify({
      merchant: { name: merchant.name, owner: merchant.owner, monthlySales: merchant.monthlySales },
      growthProfile: gp,
      signals: { openAmount: signals.openAmount, overdueAmount: signals.overdueAmount, cashPayments: signals.cashPayments, upiPayments: signals.upiPayments },
    });
    const out = parseJSON(await callLLM(sys, usr, 450));
    const allowedSave = ['paytm_gold', 'liquid_sip', 'emergency_jar'];
    const recommendedOption = gp.safeToInvest
      ? (allowedSave.includes(out.recommendedOption) ? out.recommendedOption : 'paytm_gold')
      : gp.recommendedAction;
    return {
      headline: String(out.headline || ruleGenerateGrowthPlan({ merchant, growthProfile: gp }).headline).slice(0, 80),
      message: String(out.message || ruleGenerateGrowthPlan({ merchant, growthProfile: gp }).message).slice(0, 320),
      recommendedOption,
      why: String(out.why || ruleGenerateGrowthPlan({ merchant, growthProfile: gp }).why).slice(0, 180),
      disclaimer: String(out.disclaimer || NON_ADVISORY_DISCLAIMER).slice(0, 160),
      engine: ENGINE,
    };
  } catch (e) {
    requireFallback(e);
    return { ...ruleGenerateGrowthPlan({ merchant, growthProfile: gp }), engine: 'rules (api error)' };
  }
}

function ruleAskGrowthCoach({ merchant, growthProfile, question }) {
  const gp = growthProfile;
  const q = String(question || '').toLowerCase();
  if (gp.stage === 'loan_first') {
    return {
      reply: `${merchant.owner}ji, abhi ₹${gp.loanOutstanding.toLocaleString('en-IN')} loan baaki hai. Isliye Gold ya SIP se pehle loan clear karna zyada smart hai taaki fee bache. Loan ₹0 hote hi main safe daily amount nikaal doonga.`,
      actionTag: 'repay_first',
      safeAmountHint: 0,
    };
  }
  if (gp.stage === 'build_buffer') {
    return {
      reply: `${merchant.owner}ji, aapka balance ₹${gp.balance.toLocaleString('en-IN')} hai, jabki safe restock buffer ₹${gp.restockBuffer.toLocaleString('en-IN')} hona chahiye. Agle maal ke liye paisa cash/bank mein liquid rakhein.`,
      actionTag: 'hold_cash',
      safeAmountHint: 0,
    };
  }
  if (gp.stage === 'awaiting_growth') {
    return {
      reply: `${merchant.owner}ji, abhi daily QR baseline ₹${gp.baselineDaily.toLocaleString('en-IN')}/day ke upar +10% lift confirmed nahi hai. Pehle sales growth log hone dijiye, phir safe surplus suggest karunga.`,
      actionTag: 'hold_cash',
      safeAmountHint: 0,
    };
  }
  if (/maal|stock|10000|10k|inventory/.test(q)) {
    return {
      reply: `${merchant.owner}ji, agar agle hafte maal lena hai to ₹${gp.restockBuffer.toLocaleString('en-IN')} buffer alag rakhein. Extra daily lift ₹${gp.dailyDelta.toLocaleString('en-IN')}/day mein se sirf ₹${gp.suggestedDailyMin}/day (conservative) hi Gold ya Emergency Jar mein daalna safe rahega.`,
      actionTag: 'safe_to_sweep',
      safeAmountHint: gp.suggestedDailyMin,
    };
  }
  return {
    reply: `${merchant.owner}ji, loan clear hai aur sales +${gp.growthPct}% (₹${gp.recentAvgDaily.toLocaleString('en-IN')}/day) grow hui hain. Extra amount mein se ₹${gp.suggestedDailyMin}–₹${gp.suggestedDailyMax}/day opt-in sweep safe range hai — returns market-linked hote hain, guaranteed nahi.`,
    actionTag: 'safe_to_sweep',
    safeAmountHint: gp.suggestedDailyMin,
  };
}

/**
 * Answers merchant's Hinglish/English/Marathi "what-if" questions about loan repayment,
 * restock cash planning, and optional Paytm Gold / Liquid SIP daily sweeps.
 */
async function askGrowthCoach({ merchant, growthProfile, question, history = [] }) {
  if (!KEY) {
    requireFallback();
    return { ...ruleAskGrowthCoach({ merchant, growthProfile, question }), engine: 'rules' };
  }
  const gp = growthProfile;
  try {
    const sys =
      'You are an AI Cash-Flow Habit Coach for an Indian kirana shop owner inside Paytm Udhaar Saathi. ' +
      'Answer their question in polite, practical Hinglish (Roman script) grounded strictly in the live numbers provided. ' +
      'Return ONLY valid JSON: ' +
      '{"reply": "2-3 short clear sentences citing real numbers", ' +
      '"actionTag": "repay_first|hold_cash|safe_to_sweep|info", ' +
      '"safeAmountHint": integer or null}. ' +
      'STRICT GUARDRAILS: Never give guaranteed returns, never name specific mutual fund schemes or stocks. ' +
      'If safeToInvest is false, you MUST NOT advise putting money into Gold/SIP and MUST keep safeAmountHint = 0 and actionTag = repay_first (if loanActive) or hold_cash (otherwise). ' +
      'If safeToInvest is true, any safeAmountHint must stay between 0 and suggestedDailyMax. Remind the owner to keep restock money safe if they mention buying maal/stock.';
    const recentChat = (history || []).slice(-4).map((m) => `${m.from}: ${String(m.text || '').slice(0, 140)}`);
    const usr = JSON.stringify({
      merchant: { name: merchant.name, owner: merchant.owner, monthlySales: merchant.monthlySales },
      numbers: {
        currentCashBalance: gp.balance,
        requiredRestockBuffer: gp.restockBuffer,
        extraAboveBuffer: gp.balance - gp.restockBuffer,
        baselineDailyQR: gp.baselineDaily,
        currentAvgDailyQR: gp.recentAvgDaily,
        dailyLiftAmount: gp.dailyDelta,
        dailyLiftPct: gp.growthPct,
        loanActive: gp.loanActive,
        loanOutstanding: gp.loanOutstanding,
        safeToInvest: gp.safeToInvest,
        suggestedDailyMin: gp.suggestedDailyMin,
        suggestedDailyMax: gp.suggestedDailyMax,
        stage: gp.stage,
        blockReason: gp.blockReason,
        goldPricePerGm: gp.goldGoal ? gp.goldGoal.pricePerGm : null,
        goldDaysAtMin: gp.goldGoal ? gp.goldGoal.daysAtMin : null,
        goldDaysAtMax: gp.goldGoal ? gp.goldGoal.daysAtMax : null,
        sip365Invested: gp.sipExample ? gp.sipExample.invested : null,
        sip365EstTotal: gp.sipExample ? gp.sipExample.estTotal : null,
        sip365EstExtra: gp.sipExample ? gp.sipExample.estExtra : null,
        sipAssumedAnnualPct: gp.sipExample ? gp.sipExample.assumedAnnualPct : null,
      },
      recentChat,
      question: String(question || '').slice(0, 260),
    });
    const out = parseJSON(await callLLM(sys, usr, 450));
    const allowedTags = ['repay_first', 'hold_cash', 'safe_to_sweep', 'info'];
    let actionTag = allowedTags.includes(out.actionTag) ? out.actionTag : 'info';
    let safeAmountHint = Number.isFinite(Number(out.safeAmountHint)) ? Math.round(Number(out.safeAmountHint)) : null;

    // Hard post-validation against deterministic waterfall
    if (!gp.safeToInvest) {
      actionTag = gp.loanActive ? 'repay_first' : 'hold_cash';
      safeAmountHint = 0;
    } else if (safeAmountHint !== null) {
      safeAmountHint = Math.max(0, Math.min(gp.suggestedDailyMax, safeAmountHint));
    }

    const reply = String(out.reply || ruleAskGrowthCoach({ merchant, growthProfile: gp, question }).reply).slice(0, 420);
    return { reply, actionTag, safeAmountHint, engine: ENGINE };
  } catch (e) {
    requireFallback(e);
    return { ...ruleAskGrowthCoach({ merchant, growthProfile: gp, question }), engine: 'rules (api error)' };
  }
}

module.exports = { generateReminder, interpretReply, assessCredit, explainCredit, recommendPaytmProducts, generateGrowthPlan, askGrowthCoach, PAYTM_PRODUCTS, iso, addDays, hasKey: () => !!PROVIDER, engineLabel: () => PROVIDER === 'groq' ? 'Groq (' + GROQ_MODEL + ')' : PROVIDER === 'claude' ? 'Claude API' : ALLOW_FALLBACK ? 'Rule-based fallback (offline backup)' : 'AI NOT CONFIGURED: add GROQ_API_KEY to .env' };
