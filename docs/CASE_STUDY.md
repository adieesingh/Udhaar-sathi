# Udhaar Saathi — Case Study
**Event:** Paytm Build for India AI Hackathon (Mumbai Edition — Offline Finale: 20 Dec 2026)  
**Theme:** Credit — *"Credit for the merchant and the micro-enterprise: our merchants already show us their cash flows. What lending products would they trust and keep using?"*

> **Note on Sources:** Market, Paytm, and WhatsApp figures below are sourced from One97 Communications (Paytm) Q4 FY26 / FY26 earnings disclosures, SIDBI–CRISIL (*Understanding Indian MSME Sector: Progress and Challenges*), and Meta India WhatsApp Business Platform list pricing. SOM targets and business-case unit-economics numbers are explicitly labeled as illustrative assumptions to validate in the 60-day pilot.

---

## 1. Executive Summary & Problem Evidence
Small Indian merchants (kiranas, pharmacies, hardware stores, local services) already extend informal credit (*udhaar*) to neighbourhood customers to retain loyalty, while simultaneously facing working-capital crunches when restocking inventory.

### Problem Evidence & Field Validation (Pre-Finale Action)
Before the 20 Dec finale, validate our core hypothesis directly with **4–5 Mumbai kirana / micro-merchants** (20–30 minutes total) using these exact questions, and replace the quote slots below with real verbatim quotes:
1. *"Mahine mein kitna paisa regular customers ke udhaar mein atka rehta hai?"*
2. *"Customer ko WhatsApp ya call par yaad dilane mein kya dikkat aati hai?"*
3. *"Jab dukaan mein stock bharne ke liye ₹10,000–₹25,000 chahiye hote hain, toh aap loan lene se kyun hichkichate hain?"*
4. *"Agar har customer payment ka aadha hissa apne aap loan chukta kare aur koi fixed EMI na ho, toh kya aap use use karenge?"*

> **Field Quote Slots (Collect 4–5 Mumbai merchant interviews before 20 Dec):**  
> - `[INSERT REAL QUOTE #1 — e.g., Shop name/area, monthly udhaar stuck, reason they avoid fixed EMI]`  
> - `[INSERT REAL QUOTE #2 — e.g., Shop name/area, reaction to polite Hindi/Marathi AI reminder + 50% auto-repay]`

**Udhaar Saathi** is an AI agent inside the Paytm merchant app that solves both halves of this loop:
1. **Daily-Use AI Collections Agent:** Merchants log *udhaar* in seconds. The AI sends polite reminders in Hindi, Marathi, or English with a Paytm UPI link, parses free-text replies (`"Friday ko de dungi"`, disputes, `"STOP"`), resolves dates, pauses on disputes, and follows up automatically.
2. **Dues-Backed Working Capital with Auto-Repayment:** Licensed NBFC partners use **Paytm QR/Soundbox cash flows** as a harder-to-fake anchor and **live udhaar recovery + AI chat signals** as a qualitative booster. **50% of every collected customer payment auto-repays the loan** (with QR-settlement fallback for cash payments) — eliminating fixed-EMI anxiety. Fee and APR are disclosed upfront via the partner NBFC's Key Fact Statement (KFS).

---

## 2. Target Segment & Market Sizing (12–24 Month View)

### Primary Target Segment (Beachhead)
* **Who:** Urban and semi-urban micro-retailers (kirana/grocery, pharmacy, apparel, hardware) with **₹1 lakh – ₹10 lakh monthly turnover**, active **Paytm Soundbox / POS / QR**, and regular customer *udhaar* (typically 15–80 active credit customers).
* **Why Mumbai / Maharashtra first:** High Paytm Soundbox density, dense neighbourhood retail, and trilingual reality (Hindi, Marathi, English) where rigid templates fail.

### Market Sizing (TAM → SAM → SOM)

| Tier | Definition | Verified Numbers & Exact Arithmetic | Primary Source |
| :--- | :--- | :--- | :--- |
| **TAM** (Total Addressable Market) | India's addressable formal MSME credit gap | Total MSME finance demand: **₹123 lakh Cr**; total debt demand: **₹92 lakh Cr**; **addressable debt demand (~70%): ₹64 lakh Cr** minus **formal debt supply: ₹34 lakh Cr** = **₹30 lakh crore addressable credit gap** (~24% of total finance demand; trading sector gap ~33%). | SIDBI–CRISIL (*Understanding Indian MSME Sector: Progress and Challenges*) |
| **SAM** (Serviceable Addressable Market) | Paytm's active subscription merchant ecosystem | **1.51 crore (15.1 million)** subscription merchants paying for devices like Soundbox / POS as of **Q4 FY26** (FY26 GMV: **₹23.8 lakh Cr**), compared with **7.5 lakh** unique financial services customers across consumers & merchants as of March 2026. | One97 Communications (Paytm) Q4 FY26 & FY26 Earnings Releases |
| **SOM** (12–24 Month Capturable Share) | Conservative adoption inside Paytm's device merchant base | **Target assumption:** 1%–2% device adoption (~1.5–3.0 lakh merchants) → 25%–35% credit conversion (₹15k–₹25k avg. line, 3–4 cycles/yr) → **₹180–₹1,000 Cr partner disbursals** (~0.03% of TAM). Paytm earns a fee/commission share of disbursals, not the principal. | Derived from Paytm Q4 FY26 base (conversion rates are pilot targets to validate) |

---

## 3. Business Case & Revenue Model (Paytm + NBFC Partner)
Paytm already operates a **capital-light lending distribution model** with bank and NBFC partners (generating **₹2,593 crore** in financial services distribution revenue in FY26, with **>50% of merchant loans** going to repeat borrowers). Udhaar Saathi fits directly into this LSP (Lending Service Provider) model:

* **Who holds the loan & takes risk:** RBI-licensed NBFC/bank partner underwrites and funds the loan on its balance sheet.
* **How revenue flows (Illustrative LSP Economics — exact commercial terms negotiated per partner):**
  * **Borrower pricing (illustrative prototype):** ₹15,000 average 30-day working-capital cycle at ~1.5% flat fee (₹225) or equivalent APR disclosed in the Key Fact Statement (KFS).
  * **Paytm LSP share:** Distribution + tech + collections-service fee paid by the NBFC partner (plus retention/Soundbox stickiness from daily collections usage).
  * **Direct marginal AI + messaging cost per active merchant/month:**
    * Meta India WhatsApp **Utility Template** list rate: **₹0.115 / delivered message** (+18% GST ≈ ₹0.136). Sending 15 nudges/month (strictly on dues ≥₹500) costs **~₹2.04/merchant/month**.
    * LLM inference (Groq small/mid-size model calls for reply parsing + underwriting memo): **<₹1–₹2/merchant/month** at production batching.
  * **Why it pays for itself:** Even a couple of rupees per month in AI + WhatsApp cost is recovered many times over if the collections hook converts repeat working-capital cycles and cuts lender collection leakage.

---

## 4. Why AI Is Core (Product Fails Without It)
If the LLM layer is removed, Udhaar Saathi breaks across three functions:
1. **Unstructured Multilingual Reply Understanding:** Real customers type Hinglish, Marathi, or broken English (`"Friday ko de dungi"`, `"Mi ghetle nahi, chukich aahe"`, `"bhej diya"`). Deterministic regex cannot reliably resolve relative calendar dates or separate soft excuses from disputes.
2. **Relationship-Preserving Tone Adaptation:** Adapts shopkeeper-first tone across Hindi, Marathi, and English without sounding like a recovery agency.
3. **AI Credit Underwriting Copilot (Bounded by NBFC Rules):** Reads live customer chat intents (promises, disputes, opt-outs) to apply a bounded qualitative adjustment (**-15% to +10%**), cite 3 real customer-level drivers, and draft an English NBFC audit memo — while deterministic rules enforce the **25% verified QR sales cap**.

*(In code: `agent.js` enforces AI-required mode by default, and `npm test` verifies live Groq execution, deterministic bounds, and API guardrails.)*

---

## 5. Paytm's Right to Win
* **Closed-Loop Payment Rails:** Reminder → Paytm UPI collect link → instant settlement → 50/50 loan split happens on one rail, unlike standalone *khata* apps (Khatabook/OkCredit).
* **Harder-to-Fake Cash-Flow Anchor:** Paytm observes real-time Soundbox/QR inflows and active selling days — making limits much harder to fake than self-reported ledger entries alone.
* **Existing KYC & NBFC Partnerships:** Zero new merchant-KYC friction and no balance-sheet requirement for Paytm.

---

## 6. Regulatory Realism & Compliance Architecture

| Regulation | Concrete Requirement | How Udhaar Saathi Enforces It |
| :--- | :--- | :--- |
| **RBI Digital Lending Directions & Fair Practices** | Only RBI-regulated entities (NBFCs/banks) lend; direct bank-to-bank flows; transparent KFS & APR; zero harassment. | Paytm acts strictly as LSP; loans sit on licensed partner books. Backend enforces **max 3 reminders/week**, **8:00 AM – 7:00 PM window**, **immediate pause on dispute**, and zero threats in prompts. |
| **DPDP Act 2023** | Explicit, purpose-limited consent; instant withdrawal of consent. | Merchant confirms customer consent on due entry; `STOP` immediately sets `optedOut = true` and blocks future outreach (`HTTP 409`). |
| **TRAI DLT & WhatsApp Business** | Registered headers/templates for SMS/voice; DND compliance; Meta-approved Utility templates. | Uses approved Utility templates + DLT-registered SMS/voice fallback; opt-outs sync across channels. |

---

## 7. Key Risks & Mitigations

| Risk | Why It Matters in Real Life | Concrete Mitigation |
| :--- | :--- | :--- |
| **1. Cash-at-Counter Leakage** | Many kirana customers repay *udhaar* in cash rather than via UPI links, starving link-only auto-repay. | One-tap **Cash paid** stops customer reminders; the 50% loan share settles from merchant Paytm balance or queues against daily Paytm QR/Soundbox inflows. |
| **2. Circular UPI / Fake-Udhaar Collusion** | Merchants or friends could send circular UPI payments or log fake dues to inflate credit limits. | Credit limits are **capped at 25% of verified QR sales**; production checks exclude same-device/circular UPI handles and require diverse counterparty history. |
| **3. Customer Relationship Backlash** | Automated reminders can offend regular neighbourhood buyers if tone feels pushy. | Warm shopkeeper-named phrasing, instant pause on dispute, merchant-selectable VIP/family exclusions, and strict `<3%` opt-out guardrail. |
| **4. Messaging Cost on Tiny Dues** | Repeated ₹0.115+GST WhatsApp templates on ₹100–₹200 dues erode unit economics. | Paid automated WhatsApp outreach triggers only on dues **≥ ₹500** (or >7 days overdue); smaller dues use free in-app share links. |

---

## 8. Smallest Test: 30–60 Day Pilot Design

### Pilot Setup (Same-Period Controlled Experiment)
* **Cohort:** 150–200 active Paytm Soundbox merchants in Mumbai/Thane (kirana & pharmacy verticals, ₹50,000+ monthly QR turnover, 20+ active days/month), split into two groups running over the **same 60 days** (removing seasonal bias):
  * **Group A (Treatment):** AI collections active (Days 1–60) + ₹5k–₹25k NBFC working capital unlocked from Day 21 with 50% auto-repayment.
  * **Group B (Control):** Continues manual follow-up over the exact same 60-day period.

### The One Metric That Proves or Kills the Idea (Plus Step-2 Credit Proof)
* **North Star Metric:** **14-Day Overdue Udhaar Recovery Lift (Group A vs Group B)** — target **≥ 15% lift** in overdue dues recovered within 14 days.
  * *Collections vs Credit Proof:* Step 1 (14-day recovery lift) directly proves the collections wedge; Step 2 (**auto-repayment rate on Group A loans during Days 21–60**) proves the no-fixed-EMI credit model.

### Operational Guardrails & Explicit Kill Criteria
1. **Customer Opt-Out / Complaint Guardrail:** Keep `STOP` + complaint rate `< 3%` → **Kill automated outreach if `> 5%`** (pivot to merchant-approved 1-tap send).
2. **Recovery Lift Failure:** **Kill collections wedge if 14-day recovery lift is `< 10%`** (rely purely on QR cash-flow lending).
3. **Credit Risk Guardrail:** **Kill self-reported udhaar weight if early PAR-30 delinquency exceeds NBFC partner cap (e.g., `> 5%`)** or circular-UPI gaming is detected.
