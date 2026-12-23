---
title: Legal review register
purpose: List every point in Abonten's documentation and product that requires qualified legal counsel or an official confirmation before it can be relied on, with the decision each one needs.
audience: Founder, legal counsel, compliance reviewer
scope: Public legal documents, privacy programme, payments, consumer terms, app-store obligations
status: Approved
version: 1.10
lastReviewed: 2026-12-23
technicalOwner: Engineering (repository owner)
businessOwner: Abonten Hub founder
legalReviewRequired: yes
complianceReviewRequired: yes
---

# Legal review register

> **Every item in this register requires review by qualified legal or compliance counsel.** The engineering team has not made any of these decisions and must not make them; where a specification under [specifications/](specifications/README.md) describes how something could be built, that is a technical design awaiting the decision, not a decision.

The documents in `apps/web/src/content/legal/` are **professional drafts prepared from the codebase, not legal advice**. They describe what the product actually does. Nothing in them claims — and nothing in this repository may claim — that Abonten is legally compliant, certified, licensed or approved, unless that fact has been explicitly verified and recorded here with its evidence (registration with the Data Protection Commission was verified on 2026-09-17 — item A2). This register lists what a qualified reviewer must confirm or decide. Items are grouped by the law or topic they concern; no law beyond those named is asserted to apply.

Status values: **Open** · **In review** · **Decided** (record the decision and date).

## A. Identity and registration

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| A1 | Legal name, registration number and registered address of the operating entity | Terms §1, Privacy §1, §15 | Confirm entity and insert | **Decided (2026-09-12):** Abonten Hub Ltd, private company limited by shares, registration number CS015010126, registered address House No. 10, Purple Street, Weija Block Factory, Accra — from the Registrar-General's certified Form 3 dated 04-Feb-2026; inserted. Record: `legal/company-registration.md` |
| A2 | Whether the operator must register as a data controller with Ghana's Data Protection Commission (DPC) under the Data Protection Act, 2012 (Act 843), and its registration status | Privacy §1, §11 | Confirm status; register if required; insert reference | **Decided 2026-09-17 — registered.** Provisional Certificate of Registration PROV2609522 (ref. DPC/REG/01/01/522-26), registered 16 Sep 2026, expires 15 Sep 2028; inserted in Privacy §1 (1.4-draft). Follow-ups (electronic certificate, renewal, supervisor question) in [legal/dpc-registration.md](legal/dpc-registration.md) |
| A3 | Dedicated contact channels for legal, privacy and security enquiries (email address, postal address) | Terms §19, Privacy §15, Security page | Choose channels; publish | **Decided (2026-09-12):** support@abontenhub.com, privacy@abontenhub.com, security@abontenhub.com (Google Workspace aliases on the founder's account) plus P.O. Box 465, Weija, Accra; published in Terms 1.2-draft, Privacy 1.2-draft, Security 1.1-draft and in the apps (`packages/core/src/brand/contacts.ts`). Mailbox operations: `operations/account-and-support-procedures.md`. Hours/SLA remain decision O1; disclosure policy remains S2 |
| A4 | Business Operating Permit (district assembly): Form 3 records a permit *request* with no reference number; which permits apply to Abonten's actual operations needs advice | Corporate record | Confirm whether the permit was issued; record the reference; adviser identifies applicable permits | **STATUS: VERIFICATION REQUIRED; LEGAL/BUSINESS COMPLIANCE REVIEW REQUIRED** — record in [legal/business-operating-permit.md](legal/business-operating-permit.md) |

## B. Data Protection Act, 2012 (Act 843)

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| B1 | Legal basis for each processing purpose (consent, contract, legitimate interest, legal obligation) | Privacy §3 | Map purposes to bases; confirm wording | Open |
| B2 | Cross-border transfers to processors outside Ghana (Supabase and Vercel in the EU; Cloudinary, Resend, Sentry, Expo, Google in the US/global) — safeguards and any DPC notification | Privacy §4 | Confirm safeguards (contracts, provider commitments) and whether notification is required | Open |
| B3 | Retention periods where none is implemented (transactions/tickets after deletion, messages, OTP send logs, observability records) | Privacy §9, `privacy/data-retention-and-deletion.md` | Set periods; engineering then implements jobs. Since 2026-10-18 this includes listing page views (`event_analytics_event`, `place_analytics_event`) | Open |
| B4 | Whether `abn_did` / the app install id (fraud-signal identifiers, 1-year) and the referral attribution cookies require consent or a banner under Act 843 and DPC guidance. Since 2026-10-18 the website also counts visits with Vercel Web Analytics (no cookies, nothing stored in the browser, described in Privacy §2 and Cookie §4); whether that needs more than the policy notice is part of the same question | Cookie Policy, web `proxy.ts` | Decide consent model; if a banner is required, engineering builds it | Open |
| B5 | Data-subject request handling: response time limits, identity-verification standard, whether a self-service export must be offered | Privacy §11, `privacy/privacy-rights-operations.md` | Confirm statutory timelines and minimum process | Open |
| B6 | Breach notification: thresholds, timelines and recipients (DPC, affected users) | `incident-response/pii-exposure-and-data-breach.md` | Confirm obligations; set internal deadlines | Open |
| B7 | Children: minimum age for accounts, parental-consent requirements, whether ticketing for age-restricted events imposes duties on Abonten | Terms §2, Privacy §13 | Set minimum age; decide on age gate | Open |
| B8 | Organizers and place owners as independent controllers of attendee/booking data — whether Abonten must impose written terms on them beyond the current Terms §8/§9 | Terms §8, §9, Privacy §6 | Confirm adequacy of current clauses | Open |
| B9 | Retention of the rewards ledger, financial records and audit logs **after** account deletion — justification under Act 843 | Privacy §10 | Confirm and, if needed, define the period | Open |

## C. Electronic Transactions Act, 2008 (Act 772)

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| C1 | Validity of acceptance by "continuing" (implied consent line on sign-in) versus an explicit checkbox | Web `AuthModal.tsx`, mobile sign-in | Confirm the consent mechanism is sufficient | Open |
| C2 | Electronic records and receipts: whether ticket emails / PDFs meet any record requirements | Ticket email, PDF | Confirm | Open |
| C3 | Notice period and mechanism for changes to the Terms | Terms §24 | Confirm | Open |

## D. Cybersecurity Act, 2020 (Act 1038)

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| D1 | Whether Abonten falls within any licensing, registration or critical-information-infrastructure designation under Act 1038 (**to be verified, not assumed**) | Security docs | Confirm scope | Open |
| D2 | Incident-reporting obligations to the Cyber Security Authority, if any | `incident-response/README.md` | Confirm and add to escalation | Open |
| D3 | **Responsible-disclosure safe harbour** — the public Security page §Responsible disclosure states that no legal safe harbour is offered yet. Counsel must review and approve: safe-harbour wording, researcher authorisation language, prohibited-testing boundaries, liability language, disclosure timing, good-faith protections, statements about third-party providers, researchers' handling of personal data (Act 843) | Security page 1.2-draft; `security/responsible-disclosure.md`; `/.well-known/security.txt` `Policy` link | Approve or amend wording; decide whether any legal undertaking is given | Open — **LEGAL REVIEW REQUIRED**; engineering must not draft stronger wording |

## E. Payments and consumer terms

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| E1 | Bank of Ghana payment-service licensing: confirm that Abonten, as a merchant using Paystack, carries no licence obligation of its own; confirm the same for manual payouts to organizers and field-team commissions | Terms §6, §8; `finance/` | Confirm with counsel / Paystack | Open |
| E2 | Consumer-protection review of the refund terms: service fee non-refundable; no change-of-mind refunds; organizer cancellation refunds ticket price only | Terms §7 | Confirm enforceability and required disclosures | Open |
| E3 | Taxes: VAT / levies on Abonten's service fee and on promotions; whether prices must be shown tax-inclusive; organizer tax responsibilities | Terms §6, §8, §10 | Tax advice | Open |
| E4 | Liability caps and disclaimers (Terms §20–§21) under Ghanaian consumer law | Terms §20, §21 | Confirm | Open |
| E5 | Governing law and dispute resolution: whether to require mediation/arbitration before court | Terms §23 | Decide | Open |
| E6 | Abonten Credit as a promotional, non-cash balance: confirm it does not constitute stored value / e-money requiring a licence; confirm expiry and forfeiture-on-deletion terms | Terms §12 | Confirm | Open |
| E7 | Referral and promoter incentives: any marketing / lottery / inducement rules that apply | Terms §12 | Confirm | Open |
| E8 | Field-team commissions: employment vs contractor status of team members, and tax on commission payouts | `field-operations/` | Confirm | Open |
| E9 | Chargeback handling: pausing accounts and holding payouts during disputes | Terms §7 | Confirm | Open |
| E11 | Refunds when an organizer moves or postpones an event (built 2026-11-20, [architecture/event-reschedule.md](architecture/event-reschedule.md)): a new date, a new venue in the same country, one date of several, or postponed with no date; every holder concerned is told (in the app, by push, by email and, with a verified phone in Ghana, by text) and may give their tickets back for the ticket price and the service fee for 7 days (no later than 48 hours before the date), or while postponed until the new date is set, whatever the event's refund policy; after that the ticket stands and the policy applies again; an event (or a date) moves at most twice and is postponed at most once | Terms §7; the help pages `organizers/cancelling-an-event`, `customers/refunds-and-cancellations` | Confirm that a window of this length is enough for a material change to the date under Ghanaian consumer law, that keeping a ticket by doing nothing is acceptable, and add the rule to the Terms of Sale | Open |
| E10 | Organizer refund policies (built 2026-11-19, `event.refund_policy` / `refund_cutoff_hours`, `buyerCancelGate`): an organizer may choose refunds until the event starts, until 1/2/3/7 days before, or no refunds; buyers can't cancel once the show has started; the policy may only become more generous after the first sale | Terms §7, §8 (1.5-draft); the refund line on the event page (website and app) | Confirm that a "no refunds" or cut-off policy shown before purchase is enforceable under Ghanaian consumer law, what must be shown and where (with E2), and whether a minimum refund right applies when an event changes materially | Open |

## F. Content, intellectual property and app stores

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| F1 | User-content licence wording and the copyright takedown process | Terms §13, §17 | Confirm | Open |
| F2 | Google Play Data safety form and Apple's App Privacy answers must match the Privacy Policy (data types, sharing, deletion). Both were first filed on 2026-10-04 from Privacy Policy 1.5-draft; 1.6-draft (2026-10-18) added a website-only row (Vercel Web Analytics, not used by the app) and 1.7-draft a "Page views of listings" row that the app writes too, which the existing Product interaction / App interactions answers (analytics) already cover, so the app's answers did not change; the answers are kept in `apps/mobile/store` and tabled in `deployment/store-listings.md` | Play and App Store listings | Compliance review at each release, and whenever the Privacy Policy's table of collected data changes | Open |
| F3 | Apple App Store privacy labels and account-deletion requirement (when iOS ships) | Future iOS listing | Prepare when applicable | Open |
| F4 | Trademark status of the Abonten name and logo | Terms §17 | Confirm registration | Open |
| F5 | Spotlight and Stories user content (built 2026-09-16, switched off): the licence publishers grant, the rights acknowledgement shown before posting (`CONTENT_RIGHTS_ACKNOWLEDGEMENT`), copyright and likeness takedowns through the report flow, whether music in uploaded videos is permitted, and the download option (off by default, author opt-in) | Terms §13, §17; `architecture/spotlight-and-stories.md` §3, §7 | Confirm before the Spotlight or Stories audience is Everyone | Open |
| F6 | Pilot tester confidentiality agreement (written by engineering on 2026-10-04, not read by counsel): its terms, the two-year period, the feedback licence, and whether ticking a box and typing a full name on the sign-up form is a sufficient signature under the Electronic Transactions Act, 2008 (Act 772). Also whether any reward for testers needs a permit if it is ever decided by chance | [operations/pilot-testing.md](operations/pilot-testing.md); the agreement linked from it | Review before the first tester accepts it | **Open: not reviewed by counsel.** On 2026-10-09 the founder decided to use the agreement as written for the pilot, without waiting for a review; testers accept it from 2026-10-12. The questions in this row still stand for counsel. The reward question no longer arises: testers are given no money and nothing is decided by chance (`OPERATIONAL_DECISIONS_REQUIRED.md` D10) |
| F7 | Event photos (built 2026-12-05, open to every organizer): up to eight photos besides an event's flyer, often crowd photos from a past edition. The promise the uploader ticks ("I have the right to use these photos, and the people in them would be happy to see them on Abonten"; Field Ops: "The organiser gave me these photos and is happy for them to be on Abonten"), whether identifiable people in crowd photos need anything more, photos of children, and how a person asks for a photo of them to be taken down (today: report the event; staff hide or remove one photo) | Terms §13, §17; Privacy Policy; [architecture/event-photos.md](architecture/event-photos.md) | Confirm the wording and the takedown route | Open |

## G. Communications

| # | Item | Affects | Decision needed | Status |
|---|---|---|---|---|
| G1 | If marketing emails or SMS are ever introduced: consent capture and opt-out under Act 843. **2026-09-15: a recommendation digest email is built and switched off** (`discovery_program_setting.recommendations_email_enabled = false`): opt-in only from settings, a consent record (`notification_consent_event`), a signed unsubscribe link, RFC 8058 one-click unsubscribe, the push's caps. Confirm this design meets Act 843 before the switch is turned on. | Privacy §8; `architecture/discovery-search-and-recommendations.md` §4.4 | Decide before the recommendation email switch is turned on | Open |
| G2 | Reward-notice emails: confirm they are service messages, not marketing, given the existing opt-out | Privacy §8 | Confirm | Open |
| G4 | Promoted Spotlights (built 2026-09-16, switched off): the "Sponsored" disclosure wording and placement, advertiser terms (review before running, full refund on rejection, time-based billing, no promised reach), whether sponsored content needs any further labelling for events that sell tickets, and engagement notices (likes, comments, follows) as service messages | Terms; `architecture/spotlight-and-stories.md` §4, §8 | Confirm before paid promotions are switched on for anyone outside staff | Open |
| G3 | Recommendation push notices and alerts (Discovery): confirm that an explicit in-app opt-in, a per-category switch, one-tap stop and a two-week pause meet Act 843 for promotional push; confirm how long the opt-in records (`notification_prompt_state`, and `notification_consent_event` for email) must be kept. Recommendation email is built but off; turning it on falls under G1. | Privacy §8; `architecture/discovery-search-and-recommendations.md` §4 | Confirm before switching shadow mode off for anyone outside staff | Open |

## H. Placeholders standing in for information not yet provided

These tokens appear verbatim in the public drafts. They are deliberate: the information has not been provided and must not be invented. `scripts/check-docs.mjs` counts them and fails if a legal document is marked Published or Approved while any remain.

| Placeholder | Documents | Provided by | Register item |
|---|---|---|---|
| ~~`[LEGAL ENTITY NAME — TO BE CONFIRMED]`~~ | Terms §1, Privacy §1 | **Filled 2026-09-12** from the certified Form 3: Abonten Hub Ltd | A1 (Decided) |
| ~~`[COMPANY REGISTRATION NUMBER — TO BE CONFIRMED]`~~ | Terms §1 | **Filled 2026-09-12**: CS015010126 | A1 (Decided) |
| ~~`[REGISTERED ADDRESS — TO BE CONFIRMED]`~~ | Terms §1, Privacy §1 and §15 | **Filled 2026-09-12**: registered address and P.O. Box 465, Weija, Accra | A1 (Decided) |
| ~~`[DPC REGISTRATION STATUS — TO BE CONFIRMED]`~~ | Privacy §1 | **Filled 2026-09-17** from the Commission's provisional certificate: PROV2609522, registered 16 Sep 2026, valid to 15 Sep 2028 | A2 (Decided) |
| ~~`[SUPPORT CONTACT — TO BE CONFIRMED]`~~ | Terms §19 | **Filled 2026-09-12**: support@abontenhub.com | A3 (Decided); hours/SLA still O1 |
| ~~`[PRIVACY CONTACT — TO BE CONFIRMED]`~~ | Terms §19, Privacy §15 | **Filled 2026-09-12**: privacy@abontenhub.com | A3 (Decided) |
| ~~`[SECURITY CONTACT — TO BE CONFIRMED]`~~ | Security page | **Filled 2026-09-12**: security@abontenhub.com | A3 (Decided); disclosure policy still S2 |
| `[EFFECTIVE DATE — TO BE CONFIRMED]` | Draft banner and `effectiveDate` of all four documents | Counsel at approval | See `legal/versioning-and-effective-dates.md` |

Procedure for filling them: [specifications/support-and-security-contacts.md](specifications/support-and-security-contacts.md) §3.

## H — Trust and verification

Abonten asks place owners and event organizers to send business documents so a reviewer can confirm the business is real and that the account belongs to the people who run it. Shipped 2026-09-12, switched off. Design: [architecture/trust-and-verification.md](architecture/trust-and-verification.md).

| # | Item | Where it appears | What counsel must confirm or decide | Status |
|---|---|---|---|---|
| H1 | Which documents Abonten may ask for and store: Registrar General's certificate, district-assembly Business Operating Permit, sector licences, TIN certificate, lease or tenancy agreement, utility bill, authorisation letter, and for organizers event permits and past-event material | `verification_evidence_type` seed; help `place-owners/getting-verified`, `organizers/getting-verified` | Confirm each category may lawfully be requested and held, and whether any should be removed. Nothing is mandatory: an applicant sends whatever they have. No identity documents are requested. | Open |
| H2 | Retention period for business documents under the Data Protection Act, 2012 (Act 843) | `verification_program_setting`; nightly purge job; help pages | Confirm a lawful period for unapproved and for revoked cases. Ships at 90 and 365 days as a working default, changeable by setting. Ties to decision V1 and to the R-items in [specifications/retention-jobs.md](specifications/retention-jobs.md). | Open |
| H3 | The public meaning of the Verified badge | `packages/core/src/verification/copy.ts`; badge popover on web and mobile; help pages | Confirm the wording: Abonten reviewed documents supporting the business's registration and its link to the account, and verification is **not** a guarantee of the business, its service, safety or quality. Nothing may be added that implies endorsement. | Open |
| H4 | Whether a verification decision is subject to the appeals route | [specifications/appeals-workflow.md](specifications/appeals-workflow.md); Terms | Decide whether a rejected or revoked applicant has a formal appeal beyond simply reapplying, which the product already allows. | Open |

## I — Abonten Safety

A person names trusted contacts; SOS, a missed check-in or a location share texts them (and pushes or emails them) a link to a live page showing where the person is. Shipped 2026-10-21, switched off. Design: [architecture/safety.md](architecture/safety.md). Operator handbook: [admin/safety.md](admin/safety.md).

| # | Item | Where it appears | What counsel must confirm or decide | Status |
|---|---|---|---|---|
| I1 | What Safety says it does and does not do | Safety screens on web and app; the texts, emails and pushes to contacts (`server.safety.sms.*`, `emails.safety.*`, `notices.safety_*`); the contact page | Confirm the wording never promises that anyone will answer or come, and says plainly that Abonten does not contact the police, an ambulance or any emergency service. Confirm the liability position if a text is late, fails, or a contact does not act, and whether the Terms need a Safety clause. | Open — draft wording for counsel (2026-10-22): Terms §12A "Abonten Safety", with the liability sentence left as a marked placeholder |
| I2 | Holding trusted contacts' personal data (third parties: name, phone, optional email, language) | `safety_contact`; the invite text and page `/trusted/<token>`; `safety_contact_optout` | Confirm the lawful basis under the Data Protection Act, 2012 (Act 843) for a person giving Abonten someone else's number; whether the invite text is adequate notice; that "decline" and "stop all texts" are a sufficient right to object; and how long contacts may be kept after the person's account is deleted (today: deleted with it). | Open — draft wording for counsel (2026-10-22): Privacy Policy §2 ("If someone names you as a trusted contact") and §9. Contacts are now removed when the person deletes their account (migration `20261022140000`; until then the soft delete left them) |
| I3 | Sharing a person's location with their contacts during a session, and keeping it | `safety_location`, `safety_session` last position; privacy policy §2, §5, §9; `apps/mobile/store/apple/privacy.json`, `apps/mobile/store/google-play/data-safety.csv` | Approve the privacy-policy wording before the audience is Everyone: precise location shared with the person's chosen contacts only while a session is open, positions deleted 7 days after it ends, sessions after 180 days. Confirm the store answers: "Contacts" collected for app functionality; precise location shared at the user's direction (which Google Play does not count as sharing). | Open — draft wording for counsel (2026-10-22): Privacy Policy §2, §4, §5, §9 and §10. The store answers are not changed yet: they go to both stores together with the approved policy |
| I4 | Telling an event's organizer about a guest's alert | "Tell the event team" (`event_team_alerts_enabled`, off) | Decide whether organizers may receive a guest's name, phone, note and location, what an organizer may do with it, and whether the organizer terms must say so. Off until Decided. | Open |
| I5 | Texts to people who are not Abonten users | Invite and alert texts through Hubtel, sender ID `Abontenhub` | Confirm these are service (not marketing) messages under the Electronic Communications rules and the National Communications Authority's rules on unsolicited messages, and that one invite text per contact, with a way to stop, is acceptable. | Open |

## K — Identity verification

People who run events or places prove who they are with a government ID and a live selfie on Smile ID's hosted page; Abonten keeps the outcome, the name and date of birth on the document, the last four characters of its number, keyed hashes and the expiry, never the images. Built 2026-10-23, switched off. Design: [architecture/identity-verification.md](architecture/identity-verification.md). Operator handbook: [admin/identity.md](admin/identity.md).

| # | Item | Where it appears | What counsel must confirm or decide | Status |
|---|---|---|---|---|
| K1 | Lawful basis for identity checks, and the Data Protection Commission registration | `identity_verification`; the consent box and notice on Settings › Identity verification (`identity.consent`, `identity.whatWeKeep`, `identity.whoSees`); Privacy Policy | Confirm the lawful basis under the Data Protection Act, 2012 (Act 843) for checking an ID and a face (consent, with a legitimate-interest basis for fraud prevention?), whether a selfie compared with the National Identification Authority's photo is biometric data needing more, and whether Abonten's registration (DPC PROV2609522) must be updated to cover it. Confirm the transfer to Smile ID (and from it to the NIA) and any transfer outside Ghana. | Open — consent recorded with time, notice version and language (`consent_at`, `consent_notice_version`, `consent_locale`); draft Privacy Policy section for counsel (2026-10-24) |
| K2 | How long identity records are kept | `retention_days_unsuccessful` (1 year), `retention_days_after_deletion` (2 years), `retention_days_fraud` (5 years); `identity-housekeeping` | Approve or change the periods, in particular keeping a deleted account's identity for two years so an incident can still be traced, and five years for records tied to fraud. | Open — the periods are proposals |
| K3 | What the "ID checked" badge says | `identity.badgeLabel` / `identity.badgeExplanation` (`@abonten/core/identity/copy`), event page, public profile, the Safety contact page | Confirm the badge may only say that Abonten checked a government ID and a live selfie, and that the explanation ("this does not mean Abonten vouches for this person, their events or their places") is enough. | Open |
| K4 | Giving an organizer's or owner's identity to the police | Admin › Identity › Show identity details (`identity.view_pii`, step-up, reason, audit `identity.pii.view`); Safety (contacts never get it) | Set the process for a law-enforcement request: who may approve it, what the request must contain, what is disclosed, and how the person is told (if at all). Confirm that a Safety contact must never receive the organizer's legal identity. | Open — today only staff with `identity.view_pii` can see it, with a reason, and every look is audited |
| K5 | Requiring a checked identity | `require_for_payouts`, `require_for_place_claims`, `require_for_verified_badges`, `require_for_paid_events` (all off) | Confirm Abonten may refuse payouts, claims, badges or ticket sales to someone who will not verify, and whether the Terms and the organizer terms must say so before a switch is turned on. | Open |
| K6 | The contract with Smile ID | Smile ID as processor of the images and checks | A data-processing agreement: Smile ID's retention of the images and selfies, sub-processors (the NIA), security, breach notice, deletion on request, and where the data is held. | Open — no contract yet |
| K7 | People under 18 | `minimum_age` (18); teams: `team_member.adult_confirmed_at`, `team_member_age_guard` (2026-11-16) | Confirm 18 as the minimum for running events or places on Abonten, and that a rejected minor's record may be kept for the unsuccessful-check period. Teams already ask everyone who makes or joins one to say they are 18 or older ("I'm 18 or older. Teams on Abonten are run by adults."), record when, and keep anyone an ID check found under 18 out (taking them out of every team if such a result comes later). No date of birth is asked for this. Questions for teams: is a self-statement enough without an ID check, and is 18 right for members who only scan tickets (Door staff). | Open |

## M — Pay small small

Buyers pay for an event's tickets in parts before the event; Abonten collects each part through Paystack, holds the tickets, and issues them (and records the sale for the organizer) when the last part arrives, or refunds the parts when the plan ends unfinished. No credit is extended: nobody holds a ticket they have not paid for in full, and nothing is charged on top. Built 2026-10-25, switched off. A general top-up "Abonten balance" was considered and deliberately not built (M5). Design: [architecture/ticket-plans.md](architecture/ticket-plans.md). Operator handbook: [admin/ticket-plans.md](admin/ticket-plans.md).

| # | Item | Where it appears | What counsel must confirm or decide | Status |
|---|---|---|---|---|
| M1 | Taking part payments ahead of a sale | `ticket_plan`, `ticket_plan_payment`; Paystack charges per part | Confirm that collecting part payments for one specific ticket purchase (layaway) is within Abonten's position as a merchant using Paystack (E1), is not electronic money or stored value (unlike M5), and is not consumer credit (no credit is extended, no charge is added). | Open |
| M2 | The plan terms people agree to | The checkout's Pay small small terms (`ticketPlans.term*`), the plan page, Terms of Sale | Approve the terms and add them to the Terms of Sale. Draft for counsel: "**Paying in parts.** Where an organizer offers it, you may lock the price of up to four tickets and pay for them in parts. Your first payment must be at least 20% of the total and each later payment at least 10%, until everything is paid by the deadline shown before you start (48 hours before the event). Your tickets are held for you and issued when the total is paid. If you have not paid in full by the deadline, or you cancel, or the event is cancelled, the tickets are released and what you paid is refunded to the payment methods you used, less the service-fee share of it, which is not refunded. Refunds can take several days to reach you." | Open — draft wording above |
| M3 | Holding buyers' money before the event | Plan money sits in Abonten's Paystack balance until the plan is finished (then the organizer's earning, settled 48 hours after the event) or refunded | Whether part payments must be held separately or in trust, what must be disclosed about it, and what happens to them if Abonten stops trading. | Open |
| M4 | Refunds when a plan ends | `ticket_plan_release`, refunds per part (`requestPlannedPlanRefunds`) | Confirm that refunding through each original payment method, keeping the service-fee share (T2), with no promised timing, meets consumer-protection rules (with E2), including when the event is cancelled. | Open |
| M5 | A general top-up balance (not built) | Nothing in the product | Recorded so it is not built by accident: a balance people top up and spend with many organizers is electronic money under the Payment Systems and Services Act, 2019 (Act 987), needing a Bank of Ghana licence or a licensed partner, and brings dormant balances and refund-to-another-instrument risks. Counsel to advise only if the business wants to revisit it. | Open — not built (2026-10-25) |
| M6 | Prepaid venue credits sold as open-amount tickets (built 2026-11-23, switched off) | `ticket_type.amount_mode = 'open'` behind the flag `tickets.open_amount`; [architecture/open-amount-tickets.md](architecture/open-amount-tickets.md). Design-only follow-up: [specifications/venue-credit-vouchers.md](specifications/venue-credit-vouchers.md) | An organizer such as an amusement park may sell credits the buyer chooses the amount of (one ticket for the amount); the venue loads them onto its own card at the gate and they are spent only at that venue. Confirm that this is closed-loop (redeemable only at the organizer's venue, issued by the organizer, Abonten collecting as a merchant for one purchase) and outside the electronic money rules of the Payment Systems and Services Act, 2019 (Act 987), unlike M5, before the flag is switched on for any seller of credits; and say what the organizer must tell buyers about unused credits, expiry and refunds once loaded. | Open |

## N — Tickets, entry and teams

The plan in [specifications/tickets-entry-and-teams.md](specifications/tickets-entry-and-teams.md), approved by the founder on 2026-11-15 (decisions X1–X45). Part 1, sending tickets, is built and switched off: [architecture/ticket-transfers.md](architecture/ticket-transfers.md).

| # | Item | Where | Question for counsel | Status |
|---|---|---|---|---|
| N1 | Terms for sending tickets | `ticket_transfer`; the ticket screens; Terms of Sale | Approve and add to the Terms of Sale. Draft for counsel: "**Sending a ticket.** Where the organizer allows it, you may send an unused ticket to another person's Abonten account. It moves when they accept it and gets a new code, and your copy stops working. A refund for a sent ticket goes to whoever paid for it, and only the person holding the ticket can cancel it. Abonten takes no part in, and cannot refund, any payment between people for a ticket." | Open — draft wording above |
| N2 | Reselling tickets | Part 6 of the plan | Whether Ghana law says anything about selling tickets above face value; Terms that ban reselling as a business; cancelling and refunding resellers' orders; how the money moves in resale at face value. | Open |
| N3 | Promoters | Part 7 of the plan | Promoter terms (an independent seller, not staff); whether Abonten must withhold tax on commissions or give earnings statements; paying individuals in cash; texting a buyer's number on a promoter's say-so. | Open |
| N4 | Team terms | Part 2 of the plan; built 2026-11-16: `team_program_setting.terms_version` / `terms_path`, `team_terms_acceptance` (who, which team, which version, when, which language), `team_terms_accepted()`; the "I accept the team terms for this team and confirm I may act for it" box when making a team, the Owner banner on the team page, payouts held until an Owner accepts; nothing is asked until staff publish a version | Who is responsible, the team's business or its members, and how Owners accept for the team. Draft for counsel (a new section of the Terms of Service): "**Team accounts.** An organizer or a place can be run as a team: an Abonten account that one or more people manage together, each with a role. Whoever makes a team, or makes their own account a team, confirms that they are 18 or older and that they may act for the business, organisation or group the team stands for, and accepts these terms for it; so does each Owner when these terms change. The team, and the business it stands for, is responsible for its events, places, listings, sales and refunds as an organizer or place owner is under these Terms. Each member is responsible for what they do for the team and for keeping their own account secure. Owners decide who joins and what each member may do, and remove anyone who should no longer act for the team. Abonten records which member did what, and may pause a team, or appoint an Owner, to settle a dispute about who controls it. The team's money is paid only to the team's payout account." Questions: (a) is the team, the business behind it, or each Owner liable, and how far is a member personally liable; (b) is one Owner's click binding on a registered business, and on a group with no registration; (c) must every Owner re-accept a new version, or is notice enough; (d) what Abonten may do with a team's listings and money while control is disputed. | Open — draft wording above |
| N5 | ID checks for team members and promoters | Parts 2 and 7; extends K1 and K5; built: `requireTeamMoneyIdentity` (an Owner or Finance member asking for a payout or changing the payout account passes the payouts ID requirement themselves, X5), "ID checked" on a team = at least one active Owner with a live check (`account_id_checked()`), consent recorded per check (`identity_verification.consent_at`, `consent_notice_version`) | Consent and requiring a check for Owners, Finance members and promoters paid in cash. Draft for counsel (Terms and the identity notice): "Owners and Finance members of a team can request the team's payouts and change where they go. Once Abonten requires ID checks for payouts, they each pass one before they do: a government ID and a live selfie, checked by our provider. The check is theirs as a person and is kept as described in our Privacy Policy; the team's other members see only that they passed. A team shows 'ID checked' when at least one of its Owners has passed one, never which. A promoter paid in cash will need one before their first cash payout." Questions: (a) the lawful basis for requiring the check for these roles (consent given at the check, or performance of the contract / fraud prevention); (b) whether showing members that a colleague passed is a disclosure needing notice; (c) whether the requirement must be in the Terms before the switch is turned on (see K5). | Open — draft wording above |
| N6 | Entry tools | Parts 3 and 4 | The organizer decides who gets in and Abonten supplies the tools; Abonten is not responsible for crowd safety, and the capacity warning must never read as a safety promise. | Open |
| N7 | Privacy of sending tickets and of entry | `ticket_transfer.to_phone`, the invitation text; Parts 3–6 | Texting a number a sender typed (Part 1, built): the text names the sender and the event and links to Abonten; the number is kept with the offer. Later parts: the account photo and name shown at the tent, ID cards checked in disputes, the in-and-out history kept 180 days, code lists on staff devices, wallet or card numbers used to spot resellers. | Open — Part 1 is built switched off |
| N8 | Imported lists | Part 5 | The organizer answers for the data; Abonten uses it only for entry, never for marketing, and deletes it 30 days after the event. | Open |
| N9 | Badge wording for teams | Part 2; extends H3 and K3 | "Verified business" and "ID checked" for a team. Drafted 2026-11-16 in `core` `verification.badgeLabel.team` / `badgeExplanation.team` and `identity.badgeExplanationTeam`, shown only while teams are switched on. Wording for counsel: label "Verified business"; explanation "Abonten reviewed documents supporting this business's registration and that the Owner who manages this team may act for it. Verification is not a guarantee of any event, its delivery, safety or quality." "ID checked" on a team: "Abonten checked the government ID and a live selfie of at least one of this team's Owners. It doesn't mean Abonten vouches for the team, its events or its places." Question: is "at least one Owner" honest enough when other members are unchecked, and does a renamed team's badge going back to review (X42) need saying. | Open — wording above |

## P — The On Abonten showcase

Built 2026-11-26, switched off: [architecture/showcase.md](architecture/showcase.md), handbook [admin/showcase.md](admin/showcase.md).

| # | Item | Where | Question for counsel | Status |
|---|---|---|---|---|
| P1 | Showing businesses' and organizers' names, logos and photos on the "On Abonten" wall (the landing page, Explore, the app, the "See all" page) | `showcase_entry` (staff-picked per market); the tiles reuse each account's own public profile picture or place cover and name | Do the Terms' licence for profile and listing content (with F1) cover Abonten showing a business's name and logo in its own promotional section of the site, or is the business's consent needed first (and in what form: a tick when they list, an email)? Does a business have to be able to ask to be taken off, and how quickly? Is a trademark (a business's logo) a problem when shown as a link to its own Abonten page? | Open |
| P2 | The wording "On Abonten" and that nothing implies an endorsement or an agreement | The section title and subtitle (`showcase` messages in five languages); never "partners" or "trusted by" | Is "On Abonten" with the subtitle "Hosts and places you'll find on Abonten. Tap one to see what's on." clear enough that Abonten does not endorse them or have a deal with them, under consumer-protection and advertising rules? Does the Verified mark on a tile need its explanation there too (it opens on a tap, as elsewhere)? If paid "Featured" places are ever sold (decision SC1), what label do they need? | Open |

## Q — The Shop and business tools

Built 2026-12-22/23, switched off: [architecture/shop.md](architecture/shop.md), [architecture/business-tools.md](architecture/business-tools.md), design [specifications/business-tools-and-shop.md](specifications/business-tools-and-shop.md). Opening the Shop to everyone waits on every row here (decision BT14).

| # | Item | Where | Question for counsel | Status |
|---|---|---|---|---|
| Q1 | Marketplace terms for sellers and Abonten's role | The Shop; Terms of Service (no seller section yet) | What must sellers accept before they sell (their responsibility for the goods, delivery, honest descriptions, prohibited goods, payouts 48 hours after completion, refunds taken back from their balance)? Is Abonten an intermediary (a payment and listing platform) and how is that said? | Open |
| Q2 | Terms for buyers | Checkout, the order page, Terms of Service | What must buyers be told before paying (who sells, Abonten's role, the service fee on top, cancellation until the seller accepts, how to report a problem)? | Open |
| Q3 | Consumer rights on goods | Order states, refunds (`shop_order_transition`) | Under Ghanaian consumer law, what returns and faulty-goods rights must be offered, by whom, and does a refund only through the seller's cancellation or staff meet them? | Open |
| Q4 | Prohibited goods and food sellers | First checks ([admin/shop.md](admin/shop.md)), `SHOP_CATEGORIES` | Is the prohibited list complete for Ghana? Do sellers of cooked food or drinks need a licence (FDA, the district assembly) that Abonten must ask for? | Open |
| Q5 | Giving the buyer's name, phone and address to the seller | Delivery orders (`shop_order.delivery_*`) | Is the order itself enough ground to share these with the seller under the Data Protection Act, 2012 (Act 843), and what must the privacy policy and the seller terms say about the seller's use of them? | Open |
| Q6 | Tax on the service fee for goods | `platform_fee_entry` for `Shop_Purchase` | Is VAT or another levy due on Abonten's service fee on a goods order, and must the receipt show it? | Open |
| Q7 | The "Sponsored" label | Boosted announcements in Explore and For you | Is "Sponsored" a clear enough advertising label in each language, and must the card say who paid? | Open |
| Q8 | Announcements as marketing messages | Notices and pushes to followers (`announcement_publish`) | Is following an account consent to receive its announcements as notices and pushes, or is a separate opt-in needed? Is one push a day the right limit? | Open |
| Q9 | Who is liable for delivery | Seller delivery (BT2) | When the seller delivers, how is liability for loss, damage or late delivery placed on the seller, and what must the buyer be told? | Open |

## Specifications waiting on this register

| Specification | Blocking legal items |
|---|---|
| [specifications/cookie-consent.md](specifications/cookie-consent.md) | B4 |
| [specifications/age-gate.md](specifications/age-gate.md) | B7 |
| [specifications/data-export.md](specifications/data-export.md) | B5 |
| [specifications/retention-jobs.md](specifications/retention-jobs.md) | B3, B9, E3 |
| [specifications/appeals-workflow.md](specifications/appeals-workflow.md) | E4 (wording) |
| [specifications/support-and-security-contacts.md](specifications/support-and-security-contacts.md) | — (A1 and A3 Decided; remaining steps are decisions O1 and S2) |
| [specifications/business-tools-and-shop.md](specifications/business-tools-and-shop.md) | Q1–Q9 (opening the Shop to everyone) |

Verified corporate identity: [legal/company-registration.md](legal/company-registration.md).

## How to use this register

1. Counsel works through each row and records the decision and date in the Status column.
2. Engineering implements any resulting change (for example a cookie banner, a retention job, an age gate) from the matching specification and updates the affected documents.
3. When every row a document depends on is Decided and every placeholder in section H is filled, the document can move from **Review required** to **Published** with an effective date (see `legal/versioning-and-effective-dates.md`). Never before.
