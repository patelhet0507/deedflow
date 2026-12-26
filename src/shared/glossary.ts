// Plain-English explanations for every important term, status, role, and input placeholder.
// Shown in hover/focus tooltips across DeedFlow so anyone can understand the app quickly.

export const GLOSSARY = {
  // Core concepts & workflow names
  allocation:
    'First booking step: reserves a flat/unit for a buyer, records the agreed prices, and goes to CSO and Management for approval.',
  ats:
    'Agreement to Sale (ATS): the written contract made before the final sale paper. It records the deal terms before full ownership transfers.',
  saleDeed:
    'Sale Deed: the final legal paper that officially transfers ownership of the flat/unit to the buyer.',
  directSaleDeed:
    'Direct Sale Deed: skips the ATS step when the building already has its completion permit (BU) and the buyer goes straight to the final Sale Deed.',
  workflow:
    'Step-by-step path a deal follows from booking to final handover. Each step goes to the right team automatically.',
  stage:
    'The exact step a flat/unit is currently waiting at (for example, CSO Review or Legal Check).',
  sendBack:
    'Returns a file to an earlier step to fix a mistake. A short reason is always required. There is no "Reject" button so history is never lost.',
  threeApprovals:
    'Management must give 3 separate approvals: (1) Booking/Allocation, (2) Before ATS, and (3) Before Sale Deed. One approval never replaces another.',
  moneyLock:
    'Once Management approves the booking, prices lock so regular staff cannot change them. Only Super Admin can edit them, and CFO + Management get alerted.',
  pendingPayment:
    'Also called a Financial Exception. If a buyer has not paid a fee yet, the Sale Deed can still move forward while the unpaid item stays clearly flagged until paid.',
  paperTracking:
    'Tracks who physically holds the printed paper file right now. This is separate from who has the next digital step to approve.',
  driveBackup:
    'Uploaded scans and forms are stored in Google Drive. Every replacement keeps older versions safely so nothing is silently overwritten.',
  permanentHistory:
    'Every approval, send-back, price edit, and file handover is saved forever. Records cannot be edited or deleted (this is the Audit Trail).',
  actingRole:
    'When a team member covers a step for another role (for example, CRM or CFO covering for a part-time Legal Manager). Both names are recorded.',
  delegation:
    'Temporarily hands one person’s approval tasks to an approved teammate for a set date range, such as when someone is on leave.',
  mandatoryRemark:
    'A short written note required before sending a file back, skipping an optional download, changing locked prices, or cancelling/changing a deal.',
  noHardDelete:
    'Deals, units with history, documents, and logs are never permanently deleted. Instead they are marked Cancelled, Inactive, or Replaced.',
  salesClose:
    'Confirmation by Admin that the registered document was scanned, a copy went to Accounts, and the sale is ready to close in the accounts books.',
  handover:
    'Giving the final registered document to the buyer and uploading the buyer’s signed receiving copy as proof.',
  sro:
    'Sub-Registrar Office (SRO): the government office where property agreements (ATS and Sale Deed) are officially registered.',
  garvi:
    'Government online portal used for preparing and registering property documents before visiting the Sub-Registrar Office.',
  indexII:
    'Index II: the official short summary issued by the government after a Sale Deed is registered.',
  certifiedCopy:
    'An official stamped copy of the registered Sale Deed issued by the Sub-Registrar Office.',
  skipDownload:
    'Special permission from Management allowing the team to continue without downloading Index II or Certified Copy right now. A reason is required.',
  rera:
    'RERA Number: the official government registration number for the real estate project.',
  buStatus:
    'Building Use (BU) permission status: tells you whether the building has received official permission to be occupied.',
  ccf:
    'Client Confirmation Form (CCF): the signed booking form from the buyer. Required before sending a booking to the CSO.',
  kyc:
    'Know Your Customer (KYC): basic ID check confirming who the buyer is. You only tick the checkbox here — do not upload ID cards.',
  bookingSource:
    'How the buyer found the project (for example, Direct walk-in, Agent, Channel Partner, or Employee Referral).',
  bookedBy:
    'The exact person or partner who brought the booking. Picked from a shared master list so the same name is never spelled two different ways.',
  paymentPlan:
    'The agreed schedule for how the buyer pays (for example, Construction Linked Plan or Down Payment Plan).',
  basicAmount: 'Base price of the flat/unit before taxes and extra charges.',
  gstAmount: 'Goods and Services Tax charged on the property booking.',
  runningMaintenance: 'Regular monthly/yearly building upkeep fee collected upfront.',
  maintenanceDeposit: 'One-time refundable/corpus deposit held for future building maintenance.',
  stampDuty: 'Government tax paid to legally register the property agreement.',
  legalFees: 'Fees charged for preparing, checking, and registering legal paperwork.',
  pngGasCharges: 'Charges for connecting piped natural gas (PNG) to the flat/unit.',
  tdsAmount: 'Tax Deducted at Source (TDS). Leave blank if it does not apply to this deal.',
  loanCheque: 'Optional details of a home loan cheque provided by the buyer’s bank.',
  unitChange: 'Moves a buyer from their current flat/unit to another available unit using an approved workflow. Old history stays saved.',
  customerChange: 'Updates the buyer/owner name on the deal using an approved workflow. The previous name stays visible in history.',
  cancellation: 'Cancels a deal through approvals (including CFO if money/refunds are involved). Nothing is deleted from history.',
  reopen: 'Only Super Admin can reopen a finished step if a correction is needed. A reason is required and all history stays saved.',
  superAdmin: 'Full system owner who can manage users, roles, projects, units, workflow rules, locked prices, and settings.',
  roleTitle: 'Every step belongs to a job role (like Legal Manager), not a person’s name. Whoever logs in and clicks it is saved in the history.',
  controlSheet: 'A clean printable checklist of every step in this deal — inspired by the paper cover sheet used in office files.',
  timeline: 'A step-by-step history showing every stage completed, skipped, or currently waiting.',
  outbox: 'List of automatic email alerts the system tried to send. If an email fails, work keeps moving and you can retry it here.',
  dailyReport: 'The automatic 10:00 AM summary sent to CFO, CSO, and Management listing every waiting deal across all projects.',
  workflowTemplate: 'A saved copy of a step-by-step flow that you can load back, tweak, or apply live later.',
  designatedRoles: 'Extra job roles chosen by the Super Admin who are allowed to edit workflow steps and save templates.',
  stageCode: 'Short internal ID for a step (example: ALLOC_CSO). Letters, numbers, and underscores only.',
  nominalRole: 'The main job role responsible for completing this step.',
  forwardAction: 'What kind of button action moves the deal to the next step (Submit, Request, Approve, or Complete).',
  sendBackTargets: 'Which earlier steps this stage is allowed to return the file to when something needs fixing.',
  standingActing: 'Other roles allowed to step in and complete this stage anytime — even without a temporary delegation.',
  csvImport: 'Paste multiple units at once (one per line) in the format: Unit Number, Type, Size in sq ft.',

  // Placeholders & form fields
  phAuthName: 'Type your first and last name as your team should see it in approvals and history.',
  phAuthEmail: 'Enter your work or personal email address used to sign in (for example: name@company.com).',
  phAuthPasswordSignIn: 'Enter your account password to sign in to DeedFlow.',
  phAuthPasswordSignUp: 'Choose a password with at least 6 characters to protect your account.',
  phAuthConfirmPassword: 'Type the exact same password again to make sure there are no typos.',
  phGlobalSearch: 'Type a flat number, buyer name, project, deal code, or registration office (SRO) to jump straight to that file.',
  phClientName: 'Type the buyer’s full name (or both co-buyers’ names, like "Rakesh & Sunita Agarwal").',
  phSaleDeedValue: 'Total agreed property value shown on the Sale Deed, in Indian Rupees (₹).',
  phBookingRemark: 'Optional note about who referred or helped close this booking (for example, an agent’s name).',
  phConfirmationDate: 'Date when the buyer officially confirmed they wanted this flat/unit.',
  phOnboardingDate: 'Date when the CRM team started tracking this booking in the system.',
  phDirectSdRemark: 'Explain why ATS is being skipped (for example: "Building completion permit received — going straight to Sale Deed").',
  phMoneyInput: 'Enter the amount in Indian Rupees (₹). Numbers only.',
  phTdsInput: 'Leave empty if TDS tax does not apply to this buyer/unit.',
  phCcfFile: 'Upload the signed Client Confirmation Form (PDF, JPG, or PNG). Required before sending to CSO.',
  phProjectName: 'Full display name of the building or real estate project.',
  phProjectCode: 'Short 2–5 letter nickname for charts and tables (for example: SKY for Skyrise Heights).',
  phReraNumber: 'Official government RERA registration number for this project.',
  phUnitNo: 'Flat or unit number (for example: B-404).',
  phUnitType: 'Layout or size type (for example: 2 BHK, 3 BHK, Shop, or Office).',
  phUnitArea: 'Total area of the flat/unit in square feet (optional).',
  phBulkCsv: 'One unit per line: Unit Number, Type, Square Feet. Example: C-101, 2 BHK, 1180',
  phBookedByName: 'Full name of the employee, agent, or partner. Duplicates with different capitals/spaces are blocked automatically.',
  phBookingSource: 'Name of a new way buyers find projects (for example: Website, Exhibition, or Walk-in).',
  phPaymentPlan: 'Name of a new payment schedule option (for example: 20-80 Subvention Plan).',
  phNewUserName: 'Full name of the team member you are inviting or adding.',
  phNewUserEmail: 'Their email address. DeedFlow emails a single-use, expiring login link to this address.',
  phNewUserPassword: 'Optional. Set a starting password (6+ chars) so they can log in right away, or leave blank so they set their own later.',
  phDelegationReason: 'Briefly explain why tasks are being handed over (for example: "On leave from Monday to Friday").',
  phReportFilter: 'Type any word, unit number, buyer name, or status to narrow down the table rows below.',
  phAuditSearch: 'Search history by action name, person’s name, or workflow step.',
  phFlowAuditNote: 'Optional note explaining why you changed these steps (saved permanently in the history log).',
  phActionLabel: 'Text shown on the main button people click to finish this step (for example: "Approve & Send Next").',
  phTemplateName: 'Short, clear name so your team recognizes this saved flow later (for example: "Fast Sale Deed Check").',
  phTemplateDesc: 'Explain when to use this template and what is different about it.',
  phGarviRef: 'Reference number given by the Garvi portal after preparing the agreement.',
  phSroName: 'Name of the Sub-Registrar Office where the document was registered.',
  phRegNumber: 'Official document/registration number issued by the Sub-Registrar Office.',
  phOptionalNote: 'Short optional note for this item.',
  phLoanDate: 'Date printed on the bank’s home loan cheque.',
  phLoanBank: 'Name of the bank issuing the home loan cheque.',
  phLoanChequeNo: 'Cheque number or loan document number.',
  phLoanAmount: 'Amount written on the loan cheque in Indian Rupees (₹).',
  phCfoRemark: 'Optional note about payments — becomes required if you send the file back.',
  phFormalRemark: 'Official note saved on the timeline. Required when sending a file back or skipping a requirement.',
  phCustodyLabel: 'Name of the physical folder or paper document being handed over.',
  phCustodyRemark: 'Optional note about why the paper file moved (for example: "Sent for buyer signature").',
  phCommentBody: 'Write a quick message for teammates. Type @CRM, @CFO, @MANAGEMENT, or @LEGAL_MANAGER to alert them. Does not move the workflow.',
  phReplaceReason: 'Required when uploading a newer version of an existing file. Explain what changed.',
  phOverrideValue: 'New amount in Indian Rupees (₹). Replaces the locked figure and alerts CFO + Management.',
  phOverrideReason: 'Required reason explaining why this locked price is being changed.',
  phResolveRemark: 'Optional receipt number or payment note (for example: "Bank NEFT ref #12345 verified").',
  phReopenReason: 'Required reason explaining why this completed workflow needs to be reopened.',
  phChangeReason: 'Required reason explaining why the unit, buyer, or deal is changing.',
  phChangeFinancialText: 'Summarize any refund, fee difference, or payment adjustment.',
  phNewCustomerName: 'Full name of the new buyer/owner taking over this unit.',
  phNewUserSelect: 'Pick the person currently holding the role who is stepping away.',
  phActingUserSelect: 'Pick the teammate who will temporarily handle their tasks.',
  phStartDate: 'Date and time when the temporary handover starts.',
  phEndDate: 'Date and time when the temporary handover automatically ends.',
  phDateGeneric: 'Pick the relevant date from the calendar.',
  esign: 'Your digital handwritten signature. Every time you confirm moving a step forward, this signature is automatically stamped on the deal record and printed on the document.',
  confirmAndSign: 'Before a step moves forward, a pop-up asks you to double-check and confirm. Once confirmed, your e-signature is permanently attached to that step.',
  phEsignUpload: 'Upload a clear photo/scan of your signature (PNG, JPG, or WebP) or draw it directly inside the box with your mouse or finger.',
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;
