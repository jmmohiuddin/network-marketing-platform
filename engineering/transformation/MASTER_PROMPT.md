# MASTER PROMPT (requirements source): Transform the Existing Network Marketing Platform into a Digital Network Product & Services Ecosystem

> Saved verbatim in structure from the founder's brief of 2026-11-30 so that every transformation document can cite a section number (§1–§20). Do not edit the requirements here; record deviations and decisions in `07_OPEN_DECISIONS_AND_CONFLICTS.md`.

## §1 Mission
Act as Senior Product Manager, Business Analyst, UX/UI Designer, Software Architect, Network Marketing Specialist and Full-Stack team. We already have a network marketing company platform; transform its business model, product experience, UX and functionality. New vision: a **Digital Network Product & Services Company**. Through our network marketing infrastructure we distribute and sell:
1. Digital products. 2. Subscription software (SaaS). 3. EdTech products. 4. Digital marketing services. 5. Social media management. 6. Facebook/Google/other ad-campaign management. 7. Website development. 8. Software development. 9. Business automation. 10. Future digital products and services.

Do NOT build another platform from scratch. Deeply understand the existing system and transform it into a complete, modern, user-friendly digital product distribution and network marketing ecosystem. Primary objective: make it extremely easy to join, understand the business, discover products, start selling, build a network, earn commissions and manage the business.

## §2 First: audit the existing platform
Understand: architecture; frontend/backend; database schema and relationships; authentication/authorization; member registration; referral and sponsorship; network hierarchy; commission engine; wallet and transactions; withdrawals; membership management; product management; admin dashboard; member dashboard; existing UI/UX; APIs; integrations; security mechanisms.
Identify: (1) features that work; (2) incomplete; (3) unnecessary for the new model; (4) need enhancement; (5) new features required; (6) existing functionality to preserve.
Do not blindly replace working functionality. Plan from the existing architecture. Keep backward compatibility, especially for existing members, referral relationships, financial records and commission histories.

## §3 Transform the business model
Two categories.
**A. Digital Products** (School Management System, LMS, Routine Management System, Student Management Software, CRM, Project Management, Accounting, Business Automation, AI software, other SaaS). Pricing models: monthly, quarterly, annual subscription; lifetime purchase; one-time license; custom pricing.
**B. Digital Services** (digital marketing, Facebook/Instagram ads, Google Ads, social media management, website development, e-commerce development, software development, SEO, branding/graphic design, video editing, business automation). Pricing: one-time; monthly retainer; project-based; custom quotation; recurring service packages.
Build a flexible product and service management system so administrators can introduce new offerings without developer changes.

## §4 Complete product & service marketplace
Centralized marketplace where members discover and sell all offerings. Each offering has: name, category, description, images, features, pricing, subscription plans, benefits, sales commission, eligibility requirements, sales materials, product demo, testimonials where available, FAQ, purchase or inquiry button.
Purchase workflow: discover → view details → compare plans → select plan → register/log in → pay → confirmation → access the purchased product/service → renewal reminders. Services: inquiry forms, quotation requests, sales consultations, order tracking.
Subscription management: activation, renewal, expiration, payment history, upgrade/downgrade, cancellation, renewal reminders, failed-payment handling, status tracking. A member must easily see which products their customers bought and whether subscriptions are active.

## §5 Simplify the member experience
**A. Registration:** name, email, phone, password, referral code (auto-captured from links such as `company.com/join/PHOENIX123`), terms acceptance. Sponsor info auto-populates; no network-structure jargon at sign-up.
**B. Onboarding:** guided; explains what the company does, what products/services exist, how members earn, how to sell, how referral commissions work, how to build a network, how to withdraw. Simple language, illustrations, tooltips, short walkthroughs; do not overwhelm.
**C. Dashboard:** total earnings, available balance, total sales, active customers, total referrals, network performance, active subscriptions sold, pending commissions, recent transactions. Shortcuts: Explore Products, Sell a Product, Sell a Service, Share Referral Link, My Customers, My Network, My Earnings. No clutter.

## §6 Member Sales & Distribution Center
Personal referral links; product-specific and service-specific referral links; shareable product and service pages; personalized sales landing pages; WhatsApp sharing; Facebook sharing; copy-link; lead tracking; customer tracking; sales tracking; conversion tracking. Professional conversion-focused product pages that customers understand without the member explaining the company. Simple, trustworthy, mobile-friendly purchase.

## §7 Commission & earning system
Audit and adapt the existing commission engine. Support different commission structures per product and service category: direct sales commission; referral commission; team sales commission; recurring subscription commission; service sales commission; performance bonuses; campaign incentives.
Requirements: configuration is dynamic and admin-controlled. For every transaction identify: selling member, referring member, customer, product/service, purchase amount, applicable rules, commission amount, commission status, transaction reference. Statuses: Pending, Approved, Paid, Reversed, Cancelled. Rules must account for refunds, cancellations, failed payments and subscription expirations. Do not pay recurring commissions indefinitely without a valid policy and an eligible underlying subscription. Transparent commission breakdown for members. **Critical:** do not assume every offering uses the same MLM structure; each offering has its own configurable commission policy.

## §8 CRM for members
Lead management; customer profiles; contact info; lead source; interested products; sales pipeline; follow-up reminders; communication history; purchase history; subscription info; customer status; notes. Pipeline: New Lead → Contacted → Interested → Proposal Sent → Negotiation → Converted → Lost. No external CRM needed.

## §9 Network management
Retain and enhance referral/network infrastructure. Members: view direct referrals; complete network; understand structure; individual member performance; team sales; team commissions; active vs inactive members; network growth. Offer a simple list view and a visual tree view; the tree is NOT the primary dashboard. Focus on sales and customer acquisition rather than recruiting; legitimate revenue from real product/service sales.

## §10 Learning & member training center
Getting-started guide; product knowledge; service knowledge; sales training; digital marketing training; customer communication; lead generation; closing techniques; referral-system tutorials; commission explanations; FAQ. Video lessons, written tutorials, downloadable resources, learning progress, quizzes, completion certificates. Different learning paths for beginners and experienced members.

## §11 Marketing & sales resource center
Promotional banners; social posts; product videos; service promo content; sales presentations; brochures; pricing documents; demo links; sales scripts; WhatsApp messages; email templates; FAQ. Members access/share easily; admins upload/manage resources per product/service.

## §12 Wallet & financial management
Enhance the wallet: available balance; pending commissions; lifetime earnings; withdrawal requests; transaction history; commission history; payment history; refund adjustments; withdrawal status. Transparent; every financial transaction has an auditable record; permission controls; prevent unauthorized wallet modification.

## §13 Admin dashboard & business management
Products: create/edit/archive, categories, subscription plans, pricing, commissions, product access. Services: create, packages, prices, commissions, quotations, service orders, assign delivery teams. Members: view, manage accounts, verify, memberships, referral relationships, activity. Sales: all sales, product sales, service sales, subscriptions, conversions, refunds, commissions. Finance: commission policies, approve withdrawals, review transactions, financial reports, liabilities. Analytics: total revenue, product-wise revenue, service-wise revenue, MRR, ARR, renewals, customer retention, member sales performance, referral conversions, commission expenses, refund rates.

## §14 Complete UI/UX transformation
Simple, modern, professional, intuitive, conversion-focused, mobile-first; feel like a modern digital business platform, not a complicated traditional MLM site. Principles: minimal cognitive load; clear navigation; consistent design system; simple dashboards; understandable finance; clear CTAs; responsive; accessible typography; consistent colours/spacing; reusable components.
Member navigation: Dashboard, Marketplace, My Sales, My Customers, My Network, Earnings & Wallet, Learning Center, Marketing Resources, Profile & Settings.
Admin navigation: Overview, Products, Services, Orders, Subscriptions, Members, Customers, Network, Commissions, Wallet & Withdrawals, Marketing Resources, Reports, System Settings. Adapt to existing architecture and actual workflows.
Mobile: prioritise; bottom navigation where appropriate; important actions reachable; optimised forms; effortless referral sharing; dashboards work on small screens; avoid complex tables on mobile.

## §15 Business model integrity & compliance
Legitimate digital product/service distribution business; prioritise real customer purchases and product value. Safeguards against: fake sales; self-referral manipulation; duplicate transactions; commission manipulation; referral fraud; unauthorized withdrawals; artificial subscription activity; recruitment-only commission structures. No guaranteed income promises. Do not represent recruitment alone as a source of product revenue. Commission structures, member agreements, subscriptions, payment policies and marketing claims must be reviewed for applicable Bangladesh law and any other target-market requirements. Transparent earning disclosures and clear customer refund policies.

## §16 Technical implementation requirements
Work within the existing stack unless a strong reason; reuse architecture; clean, modular code; database consistency; secure APIs; role-based access control; server-side validation of all financial operations; audit logs; no duplicate transaction processing; secure payment integrations; optimised queries; proper error handling; automated tests. Do not break production; do not remove member records, network relationships, wallet balances or transaction histories; safe migrations and backups before structural changes.

## §17 Implementation & testing strategy (phases)
1 Existing platform audit. 2 Business model transformation. 3 System architecture. 4 UX/UI transformation. 5 Product & service marketplace. 6 Member sales system. 7 Commission engine. 8 CRM & network management. 9 Admin & analytics. 10 Integration & QA.

## §18 Comprehensive QA
Test through real human-like workflows, not only API tests.
- Journey 1 New member: open referral link, register, onboarding, dashboard, understand the business, find a product, share it.
- Journey 2 Product sales: member shares link; customer opens page; selects subscription; purchases; payment confirmed; sale attributed; commission calculated; member sees the transaction.
- Journey 3 Service sales: member shares service; customer requests quotation; admin receives; service assigned; customer pays; sale and commission recorded.
- Journey 4 Subscription renewal: purchase; active; renewal notification; renewal; recurring commission per policy.
- Journey 5 Network: new member joins via referral; sponsor relationship recorded; network updates; attribution; reporting accurate.
- Journey 6 Finance: commission generated; eligible; withdrawal requested; admin reviews; processed; wallet and transaction records correct.
Also test: unauthorized access; mobile responsiveness; UI consistency; payment failures; refunds; duplicate purchases; subscription cancellation; commission reversals; security vulnerabilities; performance. A feature is not complete because its UI exists; verify backend and business logic.

## §19 Critical instructions to the development agent
1 Do not start coding immediately. 2 Understand the whole existing platform first. 3 Read every relevant existing project document and inspect the real codebase. 4 Identify the gap. 5 Create a detailed transformation roadmap. 6 Prioritise member usability and business functionality. 7 Preserve existing data and working features. 8 Do not rebuild working modules unnecessarily. 9 No unnecessary complexity. 10 No features that do not serve the business model. 11 Keep scalable for future products/services. 12 Implement and test incrementally. 13 Maintain documentation throughout. 14 Verify all integrations. 15 Do not claim completion without actual testing. If important business rules are missing, identify them and propose sensible **configurable defaults** rather than silently inventing financial policies.

## §20 Final vision
Anyone can become a digital product and service distributor without advanced technical knowledge: register in minutes; understand the company immediately; explore offerings; choose what to sell; share a personalized link; find customers; generate sales; track commissions; build a network; grow the business. A centralized ecosystem connecting digital products, digital services, customers, independent distributors, subscription revenue, sales networks, marketing resources and commission management. Think like a product company building a long-term ecosystem, not a developer adding features to an MLM app.
