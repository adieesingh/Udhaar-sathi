# Udhaar Saathi — 5-Slide Finale Pitch Deck & 4-Minute Demo Script
**Target Time:** 4:00–4:30 minutes total (leaves 30–60s buffer inside a 5-minute slot)  
**Format:** 5 clean slides + live prototype demo embedded cleanly between Slide 2 and Slide 4.

---

## Slide 1: The Merchant Credit Paradox (0:00 – 0:45)
### Slide Copy
* **Title:** Merchants Don't Hate Credit. They Hate Fixed EMIs.
* **Sub-headline:** Why 10M+ kiranas & micro-retailers stay under-served even when Paytm sees their cash flows.
* **3 Visual Blocks:**
  1. **Cash Stuck in Udhaar:** Regular neighbourhood customers buy on credit; shopkeepers feel awkward chasing friends/neighbours.
  2. **Stocking Crunch:** When wholesale stock arrives, working capital is locked in *udhaar* — but fixed daily/monthly EMIs feel risky when sales dip.
  3. **Paytm's Opportunity:** Turn daily *udhaar* recovery into an underwriting signal & effortless auto-repayment loop.
* **Market Anchor:** India faces a **₹30 lakh crore addressable MSME credit gap** (₹64L Cr addressable debt demand minus ₹34L Cr formal supply — SIDBI–CRISIL). Paytm already serves **1.51 Cr Soundbox/POS subscription merchants** (Q4 FY26), vs **7.5 lakh** financial services customers overall.

### Speaker Notes
> "Namaste judges. Meet Ramesh, a kirana owner in Mumbai. Every month he sells ₹1.85 lakh on Paytm, yet when he needs ₹5,000–₹10,000 to restock inventory, he avoids bank loans. Why? Two reasons: his cash is stuck in customer *udhaar*, and fixed EMIs scare him when weekly sales fluctuate. Meanwhile, he's awkward reminding regular customers for money.  
> **Udhaar Saathi** turns that daily pain into Paytm's strongest lending funnel: an AI collections agent inside the Paytm merchant app that recovers *udhaar* politely — and uses that exact cash flow to offer working capital that auto-repays itself."

---

## Slide 2: The Closed-Loop Solution & Why AI Is Core (0:45 – 1:25)
### Slide Copy
* **Title:** Udhaar Saathi: Polite AI Collections → Auto-Repaying Credit
* **2-Step Loop Diagram:**
  * **Loop 1 (Daily Hook): AI Collections Agent** — Sends polite Hindi/Marathi/English WhatsApp reminders with Paytm UPI link → understands messy free-text replies (`"Friday ko de dungi"`, disputes, `STOP`) → logs dates & pauses on dispute.
  * **Loop 2 (Monetization): Dues-Backed Working Capital** — AI Underwriting Copilot reads live chat intent + verified Paytm QR/Soundbox sales → instant NBFC partner offer → **50% of every collected payment auto-repays the loan.**
* **Bottom Callout:** *Remove AI and the product breaks: regex cannot parse Hinglish/Marathi excuses, resolve dates, or turn unstructured customer chats into NBFC risk signals.*

### Speaker Notes
> "Here's how the loop works. First, Ramesh logs *udhaar* in 5 seconds. Our AI contacts the customer in Hindi, Marathi, or English with a Paytm UPI link, understands messy replies like *'Friday ko de dungi'* or disputes, and obeys strict RBI-style guardrails.  
> Second, instead of Ramesh applying for a loan, the offer finds him. Our AI reads both verified QR cash flows and live customer promise/dispute signals to adjust an NBFC-backed limit. When he accepts, 50% of incoming collections auto-repay the loan — zero separate EMI. Let me show you this live."

---

## Slide 3: Live 2-Minute Product Walkthrough (1:25 – 3:15)
*(Keep this slide minimal as a backdrop while switching to `http://localhost:3000`)*

### Slide Copy
* **Title:** Live Working Prototype (Node.js + Groq LLM + Guardrails)
* **4 Checkpoints on Screen:**
  1. **Polite AI Reminder + Hinglish Promise:** Sita Devi (`"Friday ko de dungi"`) → exact date resolved.
  2. **Real-World Guardrails:** Mahesh disputes (`"Mi ghetle nahi"`) → paused; Farhan sends `"STOP"` → blocked at API.
  3. **AI Underwriting Copilot:** Live conversation signals + anti-gaming 25% QR sales anchor cap + NBFC partner memo.
  4. **Zero-EMI Auto-Repayment:** Offer accepted → UPI payment (and Cash-at-counter handling) auto-repays 50%.

### Live Demo Click-Path (Practice to under 110 seconds!)
1. **Dashboard:** Point to `Stuck in udhaar` (₹23,100) and `AI: Groq (...)` in the header.
2. **Dues tab → Sita Devi (₹2,000):** Click **Send AI reminder** → show generated polite Hindi message + UPI link.
3. **In Chat Drawer:** Click `"Friday ko de dungi"` → show AI extracted `intent: promise` and exact resolved `promiseDate`.
4. **Mahesh Patil (₹3,500):** Open chat → click `"Mi ghetle nahi, chukich aahe"` → `disputed`, reminders auto-paused.
5. **Farhan Shaikh (₹4,200):** Open chat → send `"STOP"` → close → click **Send AI reminder** → show red toast `Guardrail: Customer opted out (STOP)`.
6. **Credit tab:** Show Score (`70/100`), **Anti-Gaming Cash-Flow Cap** (`25% of monthly sales`), **AI Conversation Adjustment** (`-5%` or `+5%` with Sita/Mahesh/Farhan cited live!), and **NBFC Audit Rationale**. Click **Get money now**.
7. **Dues tab → Sita Devi → Simulate UPI payment:** Show toast `Paid via UPI. ₹1,000 auto-repaid to loan` → Dashboard & Credit progress bar update live! *(Optional 5-sec bonus: click `Cash paid` on Anita Sharma to show cash-at-counter handling.)*

---

## Slide 4: Paytm's Right to Win & Regulatory Realism (3:15 – 4:00)
### Slide Copy
* **Title:** Why Only Paytm Can Close This Loop Safely
* **Right to Win:**
  * **Closed-Loop UPI + Soundbox Rails:** No manual reconciliation; real-time collection triggers instant 50/50 split.
  * **Harder-to-Fake QR Cash-Flow Anchor:** Credit limits are capped at 25% of verified Paytm sales (plus circular-UPI graph checks) — blocking fake-udhaar gaming.
  * **Existing Merchant KYC & Licensed NBFC Partners:** Zero need to build a balance sheet or acquire merchants from scratch.
* **Right Column — Compliance by Design:**
  * **RBI Digital Lending & Fair Practices:** Licensed NBFC balance sheet, KFS/APR transparency, 8:00–19:00 window, max 3 reminders/week, pause on dispute.
  * **DPDP Act 2023:** Explicit consent + instant `STOP` opt-out enforced at API level.
  * **TRAI DLT & WhatsApp Business:** Approved utility templates & DND compliance.

### Speaker Notes
> "Judges might ask: why couldn't Khatabook do this? Because standalone ledger apps don't control the payment rail. Paytm already has the Soundbox, UPI settlement rails, merchant KYC, and licensed NBFC partners.  
> Equally important, we engineered for ground reality from day one: credit limits are anchored to verified Paytm QR sales so merchants can't game the system with fake *udhaar*; cash repayments at the counter settle cleanly from daily QR flows; and every outreach obeys RBI contact hours, frequency caps, and DPDP `STOP` consent."

---

## Slide 5: Market Opportunity & 60-Day Pilot Plan (4:00 – 4:35)
### Slide Copy
* **Title:** Addressable Market & One Metric to Prove or Kill the Idea
* **Top Half — 12–24 Month Opportunity (Sourced Baselines):**
  * **TAM:** **₹30 lakh crore** addressable MSME credit gap (₹64L Cr addressable debt demand minus ₹34L Cr formal supply — SIDBI–CRISIL).
  * **SAM:** **1.51 crore** Paytm Soundbox/POS subscription merchants (Paytm Q4 FY26; vs **7.5 lakh** financial services customers across consumers & merchants).
  * **SOM (12–24 mo Target):** **1%–2% device adoption (~1.5–3L merchants)** → **25%–35% credit conversion** (₹15–25k line, 3–4 cycles/yr) → **₹180–₹1,000 Cr partner disbursals** (~0.03% of TAM). Paytm earns a fee/commission share, not principal.
* **Bottom Half — 60-Day Mumbai Pilot (150–200 Soundbox Merchants, Same-Period Control):**
  * **Group A (Treatment) vs Group B (Control):** Same 60 days (removes seasonal bias). Group A gets AI collections + ₹5k–₹25k NBFC credit from Day 21; Group B uses manual follow-up.
  * **THE ONE METRIC (Proves or Kills):** **14-Day Overdue Udhaar Recovery Lift of Group A vs Group B (target ≥ 15% lift).** *(Credit proof follows in Step 2 via Days 21–60 auto-repayment rate on Group A.)*
  * **Guardrails & Kill Criteria:** Kill/pivot if customer opt-out >5%, recovery lift <10%, or early PAR-30 >5%.

### Speaker Notes
> "To test this fast without risking capital, our smallest test is a 60-day controlled pilot with 150 to 200 Paytm Soundbox merchants in Mumbai. Running Group A (AI collections + NBFC credit from Day 21) alongside control Group B over the same 60 days removes seasonal effects. Our single prove-or-kill metric is **14-Day Overdue Udhaar Recovery Lift of Group A vs Group B** (targeting ≥15% lift) — which proves the collections hook; credit proof then follows in Days 21–60 through the loan auto-repayment rate on Group A. If recovery doesn't lift, opt-outs cross 5%, or PAR-30 crosses 5%, we stop or pivot immediately. Thank you — happy to take questions."
