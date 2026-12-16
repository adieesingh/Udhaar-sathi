# Udhaar Saathi — Judge Q&A Prep Bank
Concise, honest, 30–45 second answers built for the Mumbai finale Q&A.

---

### 1. Unit Economics: WhatsApp Business API costs money per message. Doesn't reminding a ₹150–₹200 due destroy unit economics?
**Direct Answer:**
> "Yes — if we blindly send 3 paid WhatsApp utility templates for a ₹150 chai/kirana due, messaging eats the margin. That's why in production we apply two rules:
> 1. **Minimum threshold for automated WhatsApp/voice:** Paid outreach triggers only above a minimum ticket (e.g., ₹500+) or >7 days overdue; smaller dues use free in-app share links or weekly bundled summaries.
> 2. **Economics come from lending, not messaging:** Collections is the customer-acquisition and underwriting wedge. Meta's India list rate for a WhatsApp **Utility Template** is **₹0.115/message** (+ 18% GST, vs ₹0.8631 for Marketing), so 3 reminders cost ~₹0.41 — easily absorbed by the lending spread on a ₹5,000–₹25,000 working-capital line."

---

### 2. Fraud / Gaming: What stops a merchant from logging fake *udhaar* for friends, "paying" ₹500 back, and taking a big loan to default?
**Direct Answer:**
> "Great question — that's the #1 risk in self-reported ledger lending, and we built an **anti-gaming anchor** directly into `credit.js`:
> 1. **Verified Cash-Flow Cap:** The loan limit can **never** exceed **25% of verified Paytm QR/Soundbox monthly sales**, no matter how much *udhaar* the merchant logs.
> 2. **Bounded AI Adjustment:** Even when customer replies look positive, the AI underwriting adjustment is deterministically clamped between **-15% and +10%**, and disputed or opted-out accounts are excluded.
> 3. **Production Graph Checks:** While QR cash flow is much **harder to fake** than a self-reported ledger, circular UPI transfers between friends can still happen — so in Paytm production, we exclude same-device/circular UPI handles and require diverse counterparty UPI IDs before udhaar recovery boosts a limit."

---

### 3. Cash Reality: On a kirana store, many customers repay *udhaar* in cash at the counter, not via UPI links. Doesn't 50% auto-repay stall?
**Direct Answer:**
> "We actually built that into the prototype! If a customer pays cash at the counter, the merchant taps **Cash paid** so the AI immediately stops sending awkward reminders. And for the loan, the 50% auto-repay portion settles from the merchant's Paytm balance or queues against their **regular Paytm QR/Soundbox daily settlements** (since an active Paytm Soundbox merchant already has daily digital inflows). So cash repayments never block loan recovery."

---

### 4. RBI Digital Lending Compliance: Can an AI app decide credit limits and send collection messages without violating RBI rules?
**Direct Answer:**
> "Two strict boundaries keep us RBI-compliant:
> 1. **Lending:** Paytm acts only as the Lending Service Provider (LSP). Every rupee is lent by an **RBI-licensed NBFC/bank partner**, with a mandatory Key Fact Statement (KFS), transparent APR, and direct bank-to-bank disbursement and repayment. And our AI **never** invents an arbitrary limit — the NBFC's deterministic policy caps the limit, while the AI acts as a qualitative copilot producing an auditable memo.
> 2. **Fair Practices & DPDP/TRAI:** Our backend enforces **8:00 AM – 7:00 PM contact hours**, **max 3 reminders/week**, **immediate pause on disputes**, zero threats in prompts, and instant **STOP opt-out** across channels under DPDP Act consent rules."

---

### 5. Customer Trust & Social Awkwardness: Won't an automated bot offend regular neighbourhood customers and hurt the shopkeeper's relationship?
**Direct Answer:**
> "Only if it sounds like a debt-collection agency. That's why we deliberately designed Udhaar Saathi around three trust rules:
> 1. **Warm, shopkeeper-first tone** in the customer's own language (Hindi, Marathi, or English) — e.g., *'Namaste Sita Devi, Ramesh General Store se message hai...'*.
> 2. **Immediate de-escalation:** The moment a customer disputes (*'Mi ghetle nahi'*), reminders pause and the merchant handles it personally.
> 3. **Merchant control:** In production, merchants can exclude VIP/family customers or approve batches with one tap, and we track **opt-out + complaint rate (<3% target)** as a primary pilot guardrail."

---

### 6. Why Didn't Khatabook or OkCredit Crack This? What Is Paytm's Right to Win?
**Direct Answer:**
> "Khatabook proved merchants want digital *khata*, but standalone ledger apps don't own the **payment rail** or **daily merchant settlement flow**. When a customer pays via GPay/PhonePe or cash, Khatabook doesn't effortlessly sit inside the settlement split.
> Paytm owns **Soundbox + UPI QR rails + merchant KYC + licensed NBFC integrations** in one place. So reminder → UPI collection → credit offer → 50% auto-repayment happens in a single closed loop with zero reconciliation friction."

---

### 7. Couldn't You Just Do This With Regex / Fixed Templates Instead of an LLM?
**Direct Answer:**
> "In our own prototype, you can see why regex fails: Indian customers write code-mixed Hinglish and Marathi with typos, relative dates (*'Friday ko de dungi'*, *'agle hafte'*, *'pudhchya athvadyat'*), soft refusals, or indirect disputes (*'itna nahi liya tha'*). And on the underwriting side, regex cannot synthesize ten unstructured customer conversations into an auditable NBFC risk memo. Remove the LLM, and both reply understanding and qualitative underwriting break."

---

### 8. Wait: 14-Day Recovery Lift Proves Collections, Not Credit. What Proves Credit — and What Is Your Kill-Criteria?
**Direct Answer:**
> "You're right — and we separate the two steps cleanly in a same-period controlled pilot (150–200 Mumbai Soundbox merchants over 60 days, removing seasonal bias):
> - **Step 1 (Collections Proof — The One North Star Metric):** **14-Day Overdue Udhaar Recovery Lift** of Group A (AI collections) vs Group B (manual follow-up control), targeting **≥15% lift**. Without this, the daily hook fails.
> - **Step 2 (Credit Proof, Days 21–60):** Once Group A unlocks ₹5k–₹25k NBFC credit from Day 21, we measure the **loan auto-repayment rate** and early PAR-30 on Group A.
> - **Explicit Kill Criteria:** Stop or pivot immediately if customer `STOP`/complaint rate exceeds **5%**, recovery lift is **<10%**, or early **PAR-30 exceeds 5%**."
