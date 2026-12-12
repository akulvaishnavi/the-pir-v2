```{=html}
<!-- Page 1 -->
```
PRODUCT REQUIREMENTS DOCUMENT · SPECIFICATION Product Requirements
Document (PRD): thepir Programmable MSA-to-Stripe Telemetry Billing &
SLA Execution Engine Hackathon Track Track 1 --- Usage-Based (Stripe
Billing Meters, Subscription Schedules, Volume Tiers, Credit Grants,
Invoicing, Credit Notes, Checkout) Target Market Cross-Border Indian
OEMs, Energy Operators & Contract Labs → Global Buyers (US, EU, MEA,
SEA) Architecture Goal Production-grade startup foundation scoped for an
end-to-end 48-hour hackathon live demo 1. Executive Summary & Core
Thesis Cross-border Indian hardware OEMs, clean-energy operators, and
contract testing labs frequently sign bilateral Master Service
Agreements (MSAs) with overseas buyers where actual billable value
depends on operational outcomes (uptime, mechanical efficiency,
irradiance-normalized energy yield, and assay turnaround SLAs).
Currently, raw hardware/lab sub-parameters remain disconnected from
billing, causing finance teams to spend weeks reconciling CSV logs and
buyers to freeze invoices over minor SLA disputes. thepir bridges
physical/operational hardware outcomes and financial settlement on
Stripe: MSA Rule Compiler: Encodes bilateral MSA clauses into a
declarative two-stage pricing ontology (deriving contractual SLA metrics
from raw hardware/LIMS sub-parameters). Telemetry-to-Stripe Pipeline:
Ingests live sensor/controller/LIMS packets, computes derived SLA
states, hashes raw payloads (SHA-256) for auditability, and streams
idempotent usage events into Stripe Billing Meters. Hard-Trust
Settlement: Surfaces an Upcoming Invoice Preview paired with verifiable
sensor timelines before billing closes, generates itemized multi-tier
Stripe Invoices, and automatically executes Stripe Credit Notes for
contractual Liquidated Damages (LDs) or SLA penalties. Hackathon
Compliance Guardrails 100% Cross-Border: Indian exporter (Seller) →
Overseas buyer (US/EU/MEA/SEA) settling in USD or EUR via standard
Stripe test cards (4242...). Zero Restricted Flows: No domestic INR
payment gateway collection, no multi-party Connect split payouts, no
escrow/crowdfunding. Startup-Ready, Demo-Scoped: Built as a clean
multi-tenant SaaS architecture with a built-in Telemetry & Clock
Simulator and graceful fallback mode if Stripe keys are unconfigured. 2.
Target Verticals & MSA Parameter Ontology The platform ships with three
switchable cross-border MSA presets demonstrating how one unified rule
engine compiles raw hardware/lab sub-parameters into derived contractual
parameters and Stripe billing objects: Product Requirements Document
(PRD): thepir Page 1 of 6

------------------------------------------------------------------------

```{=html}
<!-- Page 2 -->
```
Preset Vertical Bilateral Parties Raw Sub-Parameters Ingested Derived
MSA Roadblock Parameters Automated Stripe Execution 1. Solar Microgrids
& Commercial EV Chargers (Flagship) HeliosGrid India OEM → NordicFleet &
Microgrid Ops (EU/MEA) ocpp_inverter_hea rtbeat_mins, scheduled_maint_m
ins, grid_blackout_min s, peak_hours_flag, metered_kwh,
site_irradiance_w m2, cell_temp_c effective_avail ability_pct (Weighted
SLA uptime) weather_normali zed_yield_ratio (Performance Ratio)
dispatch_tariff *band (STANDARD vs PEAK_OUTAGE) Billing Meters
(standard_kwh @ \$0.14, outage_kwh @ \$0.28) Credit Note auto- issued
for Liquidated Damages if availability \< 99.0% or PR \< 0.80 2. CNC
Machines & Textile Loom OEMs Surat Precision Machinery → Hanoi Weaving &
Auto Parts (Vietnam) plc_spindle_load* amps, cycle_pulses,
buyer_material_st arvation_flag, vibration_rms_g, motor_temp_c,
actual_vs_rated_r pm_pct, oem_fault_downtim e_hrs verified_produc
tive_hours (Active cutting/weaving hrs) mechanical_heal th_derating_fact
or (NOMINAL vs DERATED) adjusted_monthl y_floor_hrs (Take-or-pay floor
minus OEM fault downtime) Subscription Schedule for adjusted monthly
minimum commitment Multiple Usage Prices (nominal_hr @ \$22/hr,
derated_hr @ \$11/hr) 3. Contract Research Labs & Quality Inspection
BioAssay & Inspect India → Boston Therapeutics & Retail Corp (US)
instrument_run_st atus (INITIAL vs RETEST), intake_to_report\_ hrs,
client_query_hold \_hrs, rush_priority_tag , cumulative_quarte r_volume
sla_compliant_b illable_units (Valid first-pass runs) net_tat_hrs
(intake_to_repor t_hrs - client_query_hol d_hrs) volume_rebate_t ier
(0-500 vs 501+ units) Checkout + Credit Grant for upfront seasonal
retainer pack Volume-Tiered Billing Meter + Credit Note if net_tat_hrs
misses SLA 3. Technical Architecture & Tech Stack Frontend: Next.js 14+
(App Router), TypeScript, Tailwind CSS, Lucide Icons, Recharts (for
real-time telemetry vs. SLA threshold charts). Backend & ORM: Next.js
Route Handlers + Prisma ORM (SQLite local dev.db for instant hackathon
setup, cleanly typed for PostgreSQL production deployment). Product
Requirements Document (PRD): thepir Page 2 of 6

------------------------------------------------------------------------

```{=html}
<!-- Page 3 -->
```
Stripe SDK (stripe): stripe.billing.meters & stripe.billing.meterEvents
stripe.products & stripe.prices (metered, volume-tiered, and recurring
floor prices) stripe.subscriptions & stripe.subscriptionSchedules
stripe.billing.creditGrants (for prepaid lab/inspection retainers)
stripe.invoices.createPreview, stripe.invoices.finalizeInvoice,
stripe.creditNotes.create stripe.checkout.sessions & stripe.webhooks
(invoice.paid, credit_note.created) Deterministic Rule & Audit Engine
(src/lib/engine/): Pure TypeScript evaluator taking (rawSubParams,
msaPolicyJson) → { derivedMetrics, classifiedBand, unitQuantity,
unitRateMinor, slaPenaltyMinor, auditHash }. Product Requirements
Document (PRD): thepir Page 3 of 6

------------------------------------------------------------------------

```{=html}
<!-- Page 4 -->
```
4.  Database Schema (prisma/schema.prisma) generator client { provider =
    "prisma-client-js" } datasource db { provider = "sqlite" url =
    env("DATABASE_URL") } model MsaContract { id String @id
    @default(cuid()) name String vertical String // "SOLAR_EV" \|
    "CNC_LOOM" \| "LAB_INSPECTION" exporterName String buyerName String
    buyerCountry String currency String // "USD" \| "EUR"
    msaClauseSummary String policyJson String // Declarative JSON
    defining sub-param derivations, thresholds, rates & LD rules
    stripeCustomerId String? stripeSubscriptionId String?
    stripePrimaryPriceId String? stripeSecondaryPriceId String?
    stripeCreditGrantId String? createdAt DateTime @default(now())
    telemetryEvents TelemetryBatch\[\] invoices AuditInvoice\[\] } model
    TelemetryBatch { id String @id @default(cuid()) contractId String
    contract MsaContract @relation(fields: \[contractId\], references:
    \[id\]) recordedAt DateTime @default(now()) windowLabel String //
    e.g. "Day 1 - Peak Outage Dispatch" rawSubParamsJson String // Raw
    PLC / OCPP / LIMS payload derivedMetricsJson String // Computed
    availability %, PR, productive hrs, net TAT classifiedTier String //
    "PRIMARY_NOMINAL" \| "SECONDARY_SURGE_OR_DERATED" \|
    "ZERO_RATED_RETEST" billableQuantity Float unitRateMinor Int
    slaPenaltyMinor Int @default(0) auditHash String // SHA-256 digest
    of rawSubParamsJson + policy version stripeMeterEventId String?
    invoiceId String? } model AuditInvoice { id String @id
    @default(cuid()) contractId String contract MsaContract
    @relation(fields: \[contractId\], references: \[id\])
    stripeInvoiceId String? hostedInvoiceUrl String? status String //
    "PREVIEW" \| "FINALIZED" \| "PAID" subtotalMinor Int slaCreditMinor
    Int @default(0) li Product Requirements Document (PRD): thepir Page
    4 of 6

------------------------------------------------------------------------

```{=html}
<!-- Page 5 -->
```
5.  Functional Requirements & API Endpoints F1. MSA Contract
    Provisioning (POST /api/stripe/bootstrap) Initializes or syncs the
    selected MsaContract with Stripe Test Mode: Creates a Stripe
    Customer with overseas tax ID/address metadata. Provisions
    stripe.billing.meters (thepir_primary_units, thepir_secondary_units)
    and attaches multi-rate metered Prices to a Subscription (plus a
    CreditGrant for the Lab/Inspection preset). Falls back seamlessly to
    SIMULATION_MODE if STRIPE_SECRET_KEY is absent so the entire demo
    runs uninterrupted. F2. Sub-Parameter Ingestion & Derivation Engine
    (POST /api/telemetry/ingest) Accepts raw sub-parameter JSON (either
    from the interactive simulator buttons or external webhook POST).
    Computes derived MSA roadblock metrics (e.g.,
    effective_availability_pct, verified_productive_hours, net_tat_hrs).
    Generates a deterministic SHA-256 hash of the raw packet +
    timestamp + contract ID. Sends an idempotent
    stripe.billing.meterEvents.create event to Stripe and persists the
    TelemetryBatch row. F3. Live MSA Policy Editor (PATCH
    /api/contracts/\[id\]/policy) Allows editing contractual thresholds
    (e.g., changing Solar SLA availability threshold from 99.0% to
    97.5%, or CNC vibration ceiling from 2.5g to 3.2g). Immediately
    recalculates derived metrics and projected invoice totals on
    unbilled telemetry batches without requiring code changes. F4. Buyer
    Pre-Invoice Audit Portal (GET /api/invoices/preview/\[contractId\])
    Calls stripe.invoices.createPreview (or deterministic preview
    builder) to display upcoming metered line items alongside: The
    sub-parameter → derived metric calculation breakdown. Accrued SLA
    Liquidated Damage credits before finalization. Verifiable SHA-256
    audit hashes per batch. F5. Invoice Finalization, Automated Credit
    Notes & Webhooks POST /api/invoices/finalize: Finalizes the Stripe
    Invoice with telemetryRootHash and MSA clause references stored in
    metadata, automatically issues a stripe.creditNotes.create if
    slaCreditMinor \> 0, and returns hosted_invoice_url. POST
    /api/webhooks/stripe: Listens for invoice.paid and updates
    AuditInvoice.status to PAID in real time. Product Requirements
    Document (PRD): thepir Page 5 of 6

------------------------------------------------------------------------

```{=html}
<!-- Page 6 -->
```
6.  UI/UX Workspace Specification (4-Tab Executive Console) Design a
    high-contrast, modern B2B infrastructure interface branded as thepir
    (inspired by Linear + Stripe Dashboard): Top Navigation Bar: thepir
    logo + active bilateral trade route badge (e.g., HeliosGrid India →
    NordicFleet EU). Vertical MSA Switcher: Instant toggle between 1.
    Solar Microgrids & EV Chargers, 2. CNC & Textile Loom OEMs, and 3.
    Contract Labs & Inspection. Stripe Status Pill: Displays Stripe Test
    Mode Connected (or Local Simulation Mode) + "Reset Demo" button. Tab
    1 --- MSA Ontology & Rule Compiler: Displays the human-readable MSA
    Clause Card alongside a visual pipeline diagram (Raw Sub- Parameters
    → Derived MSA Metric → Stripe Meter & Credit Rule). Interactive
    threshold sliders + live JSON policy editor that updates projected
    revenue in real time. Tab 2 --- Hardware / Lab Telemetry Stream:
    Vertical-specific one-click telemetry injectors: Solar/EV: +1
    Optimal Sun Day, +1 Grid Outage Peak Dispatch (2x), +1 Inverter
    Fault Dip (96.2% Uptime) CNC/Loom: +8h Nominal Run, +8h Degraded
    Vibration (3.1g), +4h Buyer Material Starvation (Excluded)
    Lab/Inspection: +25 Passed Assays, +5 Internal Retests (Zero-Rated),
    +10 Late TAT Reports (SLA Credit) Recharts dual-axis chart plotting
    raw sub-parameters against MSA SLA threshold lines, plus a
    cryptographic log table showing SHA-256 hashes and
    stripeMeterEventId. Tab 3 --- Buyer Pre-Invoice Audit Portal:
    Zero-login overseas buyer view showing upcoming Stripe line items,
    exact mathematical derivation of every derived metric and LD credit,
    and a "Finalize Invoice & Apply SLA Credit Note" button. Tab 4 ---
    Settlement & Stripe Audit Ledger: Shows the finalized Stripe Invoice
    summary, a direct "Pay via Stripe Hosted Invoice (Test Card 4242)"
    button, the attached Stripe Credit Note badge, and a live webhook
    event stream. Product Requirements Document (PRD): thepir Page 6 of
    6
