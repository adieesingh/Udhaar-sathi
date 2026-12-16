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

module.exports = { generateReminder, interpretReply, assessCredit, explainCredit, iso, addDays, hasKey: () => !!PROVIDER, engineLabel: () => PROVIDER === 'groq' ? 'Groq (' + GROQ_MODEL + ')' : PROVIDER === 'claude' ? 'Claude API' : ALLOW_FALLBACK ? 'Rule-based fallback (offline backup)' : 'AI NOT CONFIGURED: add GROQ_API_KEY to .env' };
