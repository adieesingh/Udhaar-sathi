# Udhaar Saathi

AI collections agent + dues-backed credit for small merchants.
Built for the Paytm Build for India AI Hackathon (Mumbai), theme: Credit.

## Run

```bash
npm install
npm start            # http://localhost:3000
```

AI is **required** (no silent fallback), so the app only works with a real LLM:

1. Copy `.env.example` to `.env`
2. Put your key in it: `GROQ_API_KEY=your_groq_key`
3. `npm start`

Header shows "AI: Groq (model)" when it is connected. If the key is missing the app shows
"AI NOT CONFIGURED" and the AI actions return an error. Optional: `GROQ_MODEL` in `.env` if a model is retired.
`ALLOW_FALLBACK=1` enables a rule-based offline backup for emergencies only (not for judging).
Claude is also supported via `ANTHROPIC_API_KEY` if no Groq key is set. Never commit `.env` (already in `.gitignore`).

## What it does

1. **Collections agent**: merchant logs dues. Agent sends a polite WhatsApp-style reminder in the
   customer's language with a UPI link, reads the reply, records promise-to-pay with a resolved date,
   pauses on dispute, honours STOP.
2. **Dues-backed credit**: score from receivables quality + cash flow. Pre-approved working capital
   is offered; ~50% of every collected payment auto-repays it (no separate EMI).
3. **Guardrails** (regulatory realism): STOP opt-out, disputed dues paused, max 3 reminders/week,
   contact hours 8:00-19:00 (turn off "Demo mode" to enforce), no threats in prompts.

## 3-minute demo script

1. Dashboard: show Rs 23,100 stuck in udhaar.
2. Dues > Sita Devi > **Send AI reminder** (Hindi message with UPI link).
3. In chat, reply "Friday ko de dungi" -> agent sets the actual date, status becomes Promised.
4. Mahesh Patil: reply "Mi ghetle nahi, chukich aahe" -> dispute detected, reminders paused.
5. Farhan Shaikh: reply "STOP" -> opted out, further reminder is blocked (guardrail).
6. Credit tab: score and pre-approved limit -> **Get money now**.
7. Dues > **Simulate UPI payment** -> 50% auto-repays the loan, dashboard and feed update.

## Notes

- Data is in-memory seed data (Reset demo button restores it). No real calls, WhatsApp or payments.
- Credit numbers, fee and lender are illustrative. A real offer needs Paytm's licensed lending partner.
- Real integration would use WhatsApp Business API / voice (TRAI DLT rules apply) and Paytm UPI collect APIs.

## Files

- `server.js` API + guardrails, `agent.js` AI agent (Claude + fallback), `credit.js` scoring and auto-repay,
  `seed.js` demo data, `public/index.html` merchant dashboard and customer chat simulator.
