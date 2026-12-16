# Udhaar Saathi — Case Study
**Event:** Paytm Build for India AI Hackathon (Mumbai Edition — Offline Finale: 20 Dec 2026)  
**Theme:** Credit — *"Credit for the merchant and the micro-enterprise: our merchants already show us their cash flows. What lending products would they trust and keep using?"*

> **Note on Data Integrity:** All market, merchant-base, and unit-cost figures marked `[VERIFY & SOURCE: ...]` below must be populated from the named primary source before final submission. No statistics have been guessed or fabricated.

---

## 1. Executive Summary
Small Indian merchants (kiranas, pharmacies, hardware stores, local services) already extend informal credit (*udhaar*) to neighbourhood customers to retain loyalty, while simultaneously suffering working-capital crunches when restocking inventory. They avoid formal business loans because **fixed EMIs clash with uneven daily cash flows**, and they avoid harsh digital recovery tools because **udhaar runs on personal trust**.

**Udhaar Saathi** is an AI agent inside the Paytm merchant app that solves both halves of this loop:
1. **Daily-Use AI Collections Agent:** Merchants log *udhaar* in seconds. The AI sends polite, relationship-preserving reminders on WhatsApp/voice in Hindi, Marathi, or English with a Paytm UPI link, understands messy free-text customer replies (`"Friday ko de dungi"`, disputes, `"STOP"`), resolves relative dates, pauses on disputes, and follows up automatically.
2. **Dues-Backed Working Capital with Auto-Repayment:** Paytm's licensed lending partners use **verified Paytm QR/Soundbox cash flows** as the underwriting anchor and **live udhaar recovery quality + AI conversation signals** as a credit-limit booster. When working capital is accepted, **~50% of every collected customer payment auto-repays the loan** (with QR-settlement fallback for cash payments) — eliminating the fear of a separate fixed EMI.

**Why it wins:** Collections creates daily merchant engagement inside Paytm; that same behavioral trail reduces credit risk and grows Paytm's lending distribution without requiring merchants to fill out loan applications.

---

## 2. Target Segment & Market Sizing (12–24 Month View)

### Primary Target Segment (Beachhead)
* **Who:** Urban and semi-urban micro-retailers (kirana/grocery, medical/pharmacy, apparel, hardware, local B2B suppliers) with **₹1 lakh – ₹10 lakh monthly turnover**, active **Paytm QR / Soundbox**, and regular customer *udhaar* books (typically 15–80 active credit customers).
* **Why Mumbai / Maharashtra first:** High Paytm Soundbox density, dense neighbourhood retail where *udhaar* is standard, and trilingual reality (Hindi, Marathi, English) where existing rigid templates fail.

### Market Sizing Framework (TAM → SAM → SOM)
Instead of quoting unverified top-down guesses, calculate and cite each step using primary sources:

| Tier | Definition | Formula | Numbers to Insert & Official Source |
| :--- | :--- | :--- | :--- |
| **TAM** (Total Addressable Market) | Total annual MSME / micro-retail working-capital demand in India | Total Indian MSMEs / Kiranas × % credit-constrained × Avg. annual working-capital need | `[VERIFY & SOURCE: RBI / IFC / SIDBI MSME Credit Gap Report; BCG/Deloitte India Retail Report]` |
| **SAM** (Serviceable Addressable Market) | Paytm's active merchant network that already uses QR/Soundbox and extends customer *udhaar* | Paytm active merchants / device merchants × % extending *udhaar* × Avg. eligible ticket size | `[VERIFY & SOURCE: One97 Communications (Paytm) latest quarterly Earnings Release / Investor Presentation — active merchants, Soundbox/device base, current merchant loan penetration]` |
| **SOM** (12–24 Month Capturable Share) | Realistic conversion among Paytm's existing Soundbox / QR-active micro-merchants | Target Soundbox merchants × % adopting Collections (e.g., pilot-validated adoption rate) × % converting to Dues-Backed Credit × Avg. repeat cycles/year | `[VERIFY & SOURCE: Compute conservatively from Paytm's current merchant loan penetration rate in latest Investor Presentation as baseline, targeting a realistic uplift via Collections-led onboarding]` |

---

## 3. Why AI Is Core (Product Fails Without It)
If you remove the LLM/AI layer, Udhaar Saathi breaks immediately across three non-negotiable functions:
1. **Unstructured Multilingual Reply Understanding:** Real customers do not click buttons; they type Hinglish, Marathi, or broken English (`"Friday ko de dungi"`, `"pudhchya athvadyat deto"`, `"mi ghetle nahi, chukich aahe"`, `"bhej diya"`). Deterministic regex cannot reliably distinguish partial-payment excuses, indirect disputes, or relative dates tied to today's calendar.
2. **Relationship-Preserving Tone Adaptation:** Unlike debt-recovery bots, a kirana bot must sound like the shopkeeper's polite assistant. It adapts tone across reminder #1 vs #2 and across Hindi, Marathi, and English without shaming or threatening.
3. **AI Credit Underwriting Copilot (Bounded by NBFC Rules):** Traditional credit models see only numbers. Our AI reads live customer conversation signals (verified promise-to-pay dates, active disputes, customer opt-outs, concentration) to output an auditable **risk tier**, a **bounded qualitative adjustment (-15% to +10%)**, **3 factual evidence drivers**, and an **NBFC partner audit memo** — while deterministic guardrails enforce the verified QR cash-flow cap so the AI can never hallucinate an unsafe limit.

---

## 4. Handling Ground Realities (Honest Engineering & Product Design)
1. **The "Cash-at-Counter" Reality:** Many customers still repay *udhaar* in cash at the shop counter rather than via a WhatsApp UPI link.
   * *Design:* Merchants can mark a due **Paid in Cash** (immediately stopping customer reminders). The 50% auto-repayment split is settled from the merchant's Paytm balance or queued against their regular Paytm QR/Soundbox daily settlements — so loan repayment never stalls when customers pay cash.
2. **Anti-Gaming / Fake Udhaar Fraud:** If merchants realize more recovered *udhaar* boosts their limit, bad actors could log fake dues for friends.
   * *Design:* **Verified Cash-Flow Anchor Cap.** Credit limits are capped at **25% of verified Paytm QR/Soundbox monthly sales**, regardless of how much self-reported *udhaar* is logged. In production, repeated circular UPI IDs, same-device payments, and sudden due spikes trigger automatic exclusion.
3. **Unit Economics on Tiny Dues:** Sending multiple paid WhatsApp Business API templates for a ₹100 due hurts margins.
   * *Design:* `[VERIFY & SOURCE: Meta WhatsApp Business API India Utility Template rate in INR]` + `[VERIFY & SOURCE: Groq/LLM token cost per 1M tokens]`. In production, enforce a minimum automated reminder threshold (e.g., ₹500+ or >7 days overdue) and bundle/batch low-ticket nudges via free in-app merchant share links.

---

## 5. Paytm's Right to Win
Why Paytm can win here where standalone *khata* apps (Khatabook, OkCredit) struggled to monetize lending cleanly:
* **Closed-Loop Payment Rails:** Reminder → Paytm UPI collect link → instant settlement confirmation → automatic 50/50 split repayment happens on **one rail**, with zero manual reconciliation.
* **Soundbox & QR Cash-Flow Visibility:** Paytm already observes real-time merchant inflows, active days, and seasonal dips — providing an un-fakeable underwriting anchor.
* **Existing KYC & Merchant Trust:** Millions of merchants already have verified Paytm Merchant accounts and recognize Paytm Soundbox as their business backbone.
* **Licensed Lending Partner Marketplace:** Paytm already integrates RBI-regulated NBFC/bank partners for merchant lending, allowing rapid pilot launch without building a balance sheet from scratch.

---

## 6. Regulatory Realism & Compliance Architecture

| Regulation | Concrete Requirement | How Udhaar Saathi Enforces It |
| :--- | :--- | :--- |
| **RBI Digital Lending Directions & Fair Practices** | Only RBI-regulated entities (NBFCs/banks) lend; direct bank-to-bank flows; transparent Key Fact Statement (KFS) & APR; zero harassment/coercion. | Paytm acts strictly as Lending Service Provider (LSP) / collections tech layer; loans sit on licensed partner books. Hard guardrails: **max 3 reminders/week**, **8:00 AM – 7:00 PM contact window**, **immediate pause on dispute**, and prompt-level bans on threats/legal intimidation. |
| **DPDP Act 2023 (Data Protection)** | Explicit, purpose-limited consent before processing customer phone numbers & dues; easy withdrawal of consent. | Merchant confirms customer consent when adding a due; every message includes an explicit opt-out instruction (`STOP`). Replying `STOP` sets `optedOut = true` immediately and blocks all future outreach at the API layer. |
| **TRAI DLT & WhatsApp Business Rules** | Registered headers/templates for SMS/voice; explicit opt-in & approved utility templates for WhatsApp; DND respect for voice calls. | Collections messages route through DLT-registered templates (SMS/voice fallback) and Meta-approved WhatsApp utility templates; opt-out syncs across channels. |

---

## 7. Smallest Test: 30–60 Day Pilot Design

### Pilot Setup
* **Cohort:** 150–200 active Paytm Soundbox merchants in Mumbai/Thane (kirana & pharmacy verticals) extending regular *udhaar* (₹50,000+ monthly QR turnover, 20+ active days/month).
* **Structure:** 60-day live pilot with a licensed NBFC partner (days 1–20: Collections-only baseline to capture real recovery & opt-out data; days 21–60: Dues-backed working capital unlocked for eligible merchants with 50% auto-repayment).

### One North Star Metric (Proves or Kills the Idea)
* **Primary Decision Metric:** **30-Day Working Capital Repayment Velocity & On-Time Collection Lift** — specifically:
  * **Collections proof:** % increase in overdue *udhaar* recovered within 14 days vs merchant's pre-pilot baseline, while keeping customer **opt-out + complaint rate < 3%**.
  * **Credit proof:** **Repayment Completion Rate within 45 days** (target: >92% principal+fee recovered via 50% split without manual recovery calls).

### Explicit Kill Criteria (When We Stop or Pivot)
1. **Customer Backlash:** Opt-out (`STOP`) or merchant-reported customer complaint rate exceeds **5%** across sent reminders → *Kill automated outreach; shift to merchant-approved 1-tap send.*
2. **No Recovery Lift:** Digital UPI recovery on reminded dues is **< 10% higher** than un-reminded dues (or >80% settles in cash without merchant logging) → *Pivot to QR-only underwriting without collections.*
3. **Credit Default / Gaming:** Early 30-day delinquency exceeds **NBFC partner threshold** (e.g., >5% PAR-30) or fake-due gaming is detected → *Tighten cash-flow cap and drop self-reported udhaar weight.*
