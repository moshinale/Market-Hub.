$ErrorActionPreference = 'Stop'
$outputPath = Join-Path (Get-Location) 'Website_Client_Delivery_Playbook.docx'
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$doc = $word.Documents.Add()
$selection = $word.Selection

try {
  $doc.PageSetup.TopMargin = $word.InchesToPoints(0.72)
  $doc.PageSetup.BottomMargin = $word.InchesToPoints(0.72)
  $doc.PageSetup.LeftMargin = $word.InchesToPoints(0.78)
  $doc.PageSetup.RightMargin = $word.InchesToPoints(0.78)

  $normal = $doc.Styles.Item('Normal')
  $normal.Font.Name = 'Aptos'
  $normal.Font.Size = 10.5
  $normal.Font.Color = 0
  $normal.ParagraphFormat.SpaceAfter = 6
  $normal.ParagraphFormat.LineSpacingRule = 0
  foreach ($styleName in @('Title','Subtitle','Heading 1','Heading 2','Heading 3')) {
    $style = $doc.Styles.Item($styleName)
    $style.Font.Name = 'Aptos Display'
    $style.Font.Color = 0
  }
  $doc.Styles.Item('Title').Font.Size = 28
  $doc.Styles.Item('Title').Font.Bold = $true
  $doc.Styles.Item('Subtitle').Font.Size = 13
  $doc.Styles.Item('Heading 1').Font.Size = 17
  $doc.Styles.Item('Heading 1').Font.Bold = $true
  $doc.Styles.Item('Heading 1').ParagraphFormat.SpaceBefore = 15
  $doc.Styles.Item('Heading 1').ParagraphFormat.SpaceAfter = 7
  $doc.Styles.Item('Heading 2').Font.Size = 12.5
  $doc.Styles.Item('Heading 2').Font.Bold = $true
  $doc.Styles.Item('Heading 2').ParagraphFormat.SpaceBefore = 10
  $doc.Styles.Item('Heading 2').ParagraphFormat.SpaceAfter = 4
  $doc.Styles.Item('Heading 3').Font.Size = 10.5
  $doc.Styles.Item('Heading 3').Font.Bold = $true

  function Add-Text($text, $style = 'Normal') {
    $script:selection.Style = $script:doc.Styles.Item($style)
    $script:selection.TypeText([string]$text)
    $script:selection.TypeParagraph()
  }
  function Add-Bullet($text) {
    $script:selection.Style = $script:doc.Styles.Item('List Bullet')
    $script:selection.TypeText([string]$text)
    $script:selection.TypeParagraph()
  }
  function Add-Number($text) {
    $script:selection.Style = $script:doc.Styles.Item('List Number')
    $script:selection.TypeText([string]$text)
    $script:selection.TypeParagraph()
  }
  function Add-Table($headers, $rows) {
    $rowCount = $rows.Count + 1
    $colCount = $headers.Count
    $table = $script:doc.Tables.Add($script:selection.Range, $rowCount, $colCount)
    $table.Borders.Enable = 1
    $table.Borders.OutsideColor = 14277081
    $table.Borders.InsideColor = 14277081
    $table.Range.Font.Name = 'Aptos'
    $table.Range.Font.Size = 9
    $table.Range.ParagraphFormat.SpaceAfter = 3
    $table.Range.Cells.VerticalAlignment = 1
    for ($c = 0; $c -lt $colCount; $c++) {
      $cell = $table.Cell(1, $c + 1)
      $cell.Range.Text = [string]$headers[$c]
      $cell.Shading.BackgroundPatternColor = 5571378
      $cell.Range.Font.Color = 16777215
      $cell.Range.Font.Bold = $true
    }
    for ($r = 0; $r -lt $rows.Count; $r++) {
      for ($c = 0; $c -lt $colCount; $c++) {
        $cell = $table.Cell($r + 2, $c + 1)
        $cell.Range.Text = [string]$rows[$r][$c]
        if ($r % 2 -eq 1) { $cell.Shading.BackgroundPatternColor = 16119285 }
      }
    }
    $table.AutoFitBehavior(1) | Out-Null
    $script:selection.SetRange($table.Range.End, $table.Range.End)
    $script:selection.TypeParagraph()
  }

  $selection.ParagraphFormat.Alignment = 0
  $selection.Style = $doc.Styles.Item('Title')
  $selection.TypeText('Website Client Delivery Playbook')
  $selection.TypeParagraph()
  $selection.Style = $doc.Styles.Item('Subtitle')
  $selection.TypeText('A practical process for planning, building, securing, launching, and supporting business websites')
  $selection.TypeParagraph()
  $selection.TypeParagraph()
  $selection.Style = $doc.Styles.Item('Normal')
  $selection.Font.Size = 12
  $selection.TypeText('Use this handbook as a repeatable checklist when a shop, gym, organization, or other business asks you to build a website. It covers the work from the first client conversation through post-launch support.')
  $selection.TypeParagraph()
  $selection.TypeParagraph()
  $selection.Font.Size = 10
  $selection.Font.Italic = $true
  $selection.TypeText('Working principle: agree on the business outcome, prove the important journeys, protect the data, and plan who maintains the system after launch.')
  $selection.TypeParagraph()
  $selection.Font.Italic = $false
  $selection.InsertBreak(7)

  Add-Text 'Contents', 'Heading 1'
  $tocRange = $selection.Range
  $doc.TablesOfContents.Add($tocRange, $true, 1, 2) | Out-Null
  $selection.EndKey(6) | Out-Null
  $selection.TypeParagraph()
  $selection.InsertBreak(7)

  Add-Text 'How to use this handbook', 'Heading 1'
  Add-Text 'Read the workflow once before taking on a client project. Then reuse the checklists and templates near the end of the handbook. Tailor the scope to the client’s actual business, location, data, and risk. A small brochure site and a payment system do not need the same architecture or review.'
  Add-Text 'No developer can promise a website is 100% secure or will never fail. You can promise a defined scope, documented controls, tests against agreed requirements, a recovery plan, and a maintenance arrangement.'
  Add-Text 'MarketHub is a learning/demo project. Its demo payment option is simulated and its products come from a demo catalog. Do not treat a demo checkout as a real payment integration or deploy sample data as a client’s inventory.'

  Add-Text '1. Qualify the project before you quote', 'Heading 1'
  Add-Text 'Start by learning whether the work is a fit. A short discovery call can prevent weeks of building the wrong system.'
  Add-Text 'Ask the client:', 'Heading 2'
  foreach ($x in @(
    'What business problem should the website solve? How do you handle this process today?',
    'Who are the users, and what does each user need to accomplish?',
    'Which feature matters most at launch? Which features can wait for a later phase?',
    'What services, software, payment providers, booking tools, email systems, or shipping services must connect?',
    'What information will be collected? Does it include payment, health, children’s, employee, identity, or other sensitive data?',
    'Which countries or regions will the site serve? Which languages, currencies, tax rules, and privacy rules may apply?',
    'Who supplies and approves copy, photography, logos, product data, class schedules, and policies?',
    'Who will operate the site each day, and what training do they need?',
    'What is the budget, target date, decision process, and approval contact?',
    'What does success look like after 30, 90, and 365 days?'
  )) { Add-Bullet $x }
  Add-Text 'Fit and risk check', 'Heading 2'
  foreach ($x in @(
    'Decide whether a managed platform or custom development is the better fit. Consider total cost, maintenance skill, integrations, and the client’s ability to operate it.',
    'Identify regulated or high-impact areas early, such as health information, financial services, children’s data, or employee records. The client may need specialist legal or compliance advice.',
    'Decline or re-scope work when the deadline, budget, access, or requirements make the promised result unrealistic.'
  )) { Add-Bullet $x }

  Add-Text '2. Define scope, ownership, and acceptance', 'Heading 1'
  Add-Text 'Write an agreement before development. Keep the proposal understandable to the business owner and specific enough to prevent disagreements.'
  Add-Text 'The proposal should state', 'Heading 2'
  foreach ($x in @(
    'Business goals and user groups.',
    'Included pages, user journeys, integrations, roles, and administrative features.',
    'Explicit exclusions, assumptions, client dependencies, and content responsibilities.',
    'Milestones, target dates, review windows, price, payment schedule, and how change requests affect them.',
    'Acceptance criteria for each major feature; define what evidence will show that it works.',
    'Who owns the source code, domain, hosting account, payment account, data, and design assets.',
    'Support period, maintenance duties, response times, service costs, and what is outside the support agreement.'
  )) { Add-Bullet $x }
  Add-Text 'Turn vague requests into testable requirements', 'Heading 2'
  Add-Text 'Weak: “Make bookings work.” Better: “A signed-in member can see available classes for the next four weeks, reserve one available place, receive a confirmation, and cancel up to 12 hours before the class. Staff can see the roster. A class at capacity cannot be overbooked.”'
  Add-Text 'Use a change-control step: record the requested change, estimate its effect on cost and schedule, and get written approval before doing the added work.'
  Add-Text 'Acceptance is not a security guarantee. It means the client has reviewed the agreed requirements and accepted the delivered behavior, with known issues recorded.'

  Add-Text '3. Choose the solution and map the system', 'Heading 1'
  Add-Text 'Select technology after requirements are clear. Prefer the simplest solution that satisfies the business and can be maintained by someone after handover.'
  Add-Text 'Plan the system boundaries', 'Heading 2'
  foreach ($x in @(
    'Frontend: public pages, dashboards, mobile behavior, accessibility, and content management.',
    'Backend: business rules, identity, permissions, API endpoints, scheduled work, and integration callbacks.',
    'Data: records, ownership, retention, deletion, backup, restore, and migration strategy.',
    'External services: payment, email, shipping, calendar, booking, analytics, search, or identity provider.',
    'Operations: hosting, environments, secrets, logs, alerts, backups, rollback, and support ownership.'
  )) { Add-Bullet $x }
  Add-Text 'Write down the important data flows. For example: browser -> application server -> order database; payment provider -> signed webhook -> order status. Decide what the system should do if email or the provider is unavailable.'
  Add-Text 'Use separate development, staging, and production environments. Use fake data in development. Do not copy production customer records to staging without a specific approved need and safeguards.'

  Add-Text '4. Design the user experience and content', 'Heading 1'
  foreach ($x in @(
    'Map the critical journeys before designing every page. Include success, validation, empty, loading, and error states.',
    'Create low-detail wireframes first; then a clickable prototype for the client to review before expensive implementation.',
    'Design for small screens, keyboard use, readable contrast, labels, focus indicators, and clear form errors.',
    'Agree on the content structure, navigation, page titles, calls to action, image rights, and who maintains each section.',
    'For commerce or bookings, make pricing, availability, cancellation, delivery, and payment status clear before submission.'
  )) { Add-Bullet $x }
  Add-Text 'Accessibility is part of the interface, not a final cosmetic check. Use semantic headings, meaningful link text, form labels, keyboard operation, and text alternatives for informative images.'

  Add-Text '5. Create the security and privacy plan', 'Heading 1'
  Add-Text 'Before coding sensitive workflows, list the assets, threats, and controls. Keep only the data needed for the business purpose. Decide who can access it, how long it is kept, how it is deleted, and how a person can request help.'
  Add-Text 'Core security controls', 'Heading 2'
  foreach ($x in @(
    'Authentication: use a proven identity/session approach. Hash passwords with a modern password-hashing algorithm; never store plaintext passwords. Add multi-factor authentication for administrators where possible.',
    'Authorization: enforce roles and record ownership on the server for every read and write. Deny access by default. Do not rely on hidden buttons or client-side checks.',
    'Sessions: use unpredictable session identifiers and secure cookie settings such as HttpOnly, Secure in production, and an appropriate SameSite policy. Enforce expiration and invalidate sessions on logout.',
    'Input and output: validate data on the server, use safe parameterized database operations, encode output for its context, and limit request size and frequency.',
    'Secrets: keep database credentials, signing keys, and provider secrets in environment or secret-management services. Never commit them or expose them with a public frontend variable.',
    'Browser protections: use HTTPS and suitable response security headers. Consider a Content Security Policy that matches the site’s scripts and integrations.',
    'Uploads: limit size and allowed types, verify content rather than trusting file extensions, store outside executable paths, and apply malware scanning when appropriate.',
    'Abuse controls: rate-limit login, password reset, booking, checkout, and other expensive or abuse-prone operations. Monitor repeated failures.',
    'Dependencies: keep a lockfile, review updates, scan dependencies, remove unused packages, and protect source-code accounts with MFA and least privilege.',
    'Logging: record security-relevant events and errors, but never log passwords, full payment details, session tokens, or unnecessary personal data.',
    'Recovery: make encrypted backups, restrict access, set retention, and test restoring them. A backup that has never been restored is unproven.'
  )) { Add-Bullet $x }
  Add-Text 'Payment handling', 'Heading 2'
  Add-Text 'Use a reputable payment provider’s hosted checkout or supported tokenized integration. Do not store card numbers or card security codes in your application. Verify payment completion on the server using the provider’s signed webhook or server API, not only a browser redirect. Make webhook processing idempotent so a repeated event cannot create duplicate fulfillment.'
  Add-Text 'Using a hosted payment page can reduce the card data your application handles, but it does not automatically make every merchant obligation disappear. The applicable PCI DSS scope depends on how the payment page is implemented and the merchant’s eligibility. Confirm the design with the payment provider and the client’s compliance contact.'
  Add-Text 'Privacy and compliance', 'Heading 2'
  Add-Text 'Identify the business location, customer locations, data types, and vendors before deciding which legal rules apply. The client should approve its privacy notice, terms, refund/cancellation rules, cookie choices, and retention policy. Do not invent legal language or claim certification; involve qualified counsel or compliance professionals when needed.'

  Add-Text '6. Build in small, reviewable increments', 'Heading 1'
  foreach ($x in @(
    'Create a version-controlled repository under the client’s organization. Use branches or pull requests so changes can be reviewed.',
    'Keep configuration distinct for local, staging, and production. Document required variables without publishing their secret values.',
    'Build one complete business journey at a time: interface, server rule, database behavior, permissions, and failure states.',
    'Use database migrations that can be reviewed and applied consistently. Back up production before risky data changes and define rollback or forward-repair steps.',
    'Review code for authorization, validation, error handling, logging, and exposure of secrets before merging.',
    'Automate formatting, linting, type checking, build checks, dependency scanning, and the test suite in continuous integration where practical.',
    'Keep demo data, test payment modes, and feature flags clearly separated from production configuration.'
  )) { Add-Number $x }
  Add-Text 'Use short written updates with the client: what is done, what needs review, what is blocked, and whether a decision affects cost or schedule.'

  Add-Text '7. Test functionality, security, and usability', 'Heading 1'
  Add-Text 'Prepare a test plan from the agreed requirements. Test valid paths and failure paths. A checkmark in a test report should point to evidence, such as a test result or observed workflow.'
  Add-Table @('Test area','Examples') @(
    ,@('Business behavior','Price totals, stock or class capacity, booking limits, order status, refunds, cancellations, and notifications.')
    ,@('Validation and failure','Missing fields, malformed input, duplicate clicks, network timeout, provider rejection, unavailable email, and retry behavior.')
    ,@('Permissions','Anonymous access, customer access to own records, attempts to read another user’s records, and staff/admin actions.')
    ,@('Security','Authentication and authorization paths, input handling, session expiry, secret exposure checks, security headers, and dependency findings.')
    ,@('Compatibility','Current supported browsers, phone/tablet/desktop layouts, slow connection, and common viewport sizes.')
    ,@('Accessibility','Keyboard-only navigation, visible focus, labels, error announcements, contrast, heading order, and screen-reader spot checks.')
    ,@('Operations','Production build, migration, backup, restore, monitoring, alert path, and rollback rehearsal.')
  )
  Add-Text 'Include automated tests at appropriate levels: unit tests for isolated rules, integration tests for database and provider boundaries, and end-to-end tests for the most important user journeys. Also do hands-on review; automation cannot judge every workflow or design issue.'
  Add-Text 'User acceptance testing', 'Heading 2'
  foreach ($x in @(
    'Give the client a staging URL, test accounts, sample data, and a short script for the workflows they must review.',
    'Record each issue with steps to reproduce, expected result, actual result, severity, owner, and status.',
    'Retest fixes and ask the client to confirm acceptance against the signed criteria.',
    'List deferred features and accepted limitations separately from defects.'
  )) { Add-Bullet $x }

  Add-Text '8. Prepare for launch and deploy', 'Heading 1'
  Add-Text 'Do not point the public domain at a release that has not passed the agreed staging review. Use a launch checklist and have a named person responsible for each item.'
  foreach ($x in @(
    'Client has approved the content, visual design, requirements, privacy/terms text, and open issue list.',
    'Production secrets and service accounts are configured securely; test keys and demo payment modes are disabled.',
    'Domain DNS, HTTPS certificates, email sending domain, payment webhooks, and external callbacks are configured and verified.',
    'Database migration has been reviewed. A current backup exists, a restore path is documented, and the rollback/forward-fix plan is known.',
    'Build succeeds from a clean checkout. Error pages, logs, alerts, analytics choices, and rate limits are configured.',
    'Run smoke checks after deployment: home page, sign-in, key business workflow, permission denial, email/payment or booking callback, and admin access.',
    'Confirm who is on call for launch and how the client reports a production issue.'
  )) { Add-Bullet $x }

  Add-Text '9. Handover, maintenance, and incident response', 'Heading 1'
  Add-Text 'Delivery is incomplete until the client can operate the system and knows who keeps it safe.'
  foreach ($x in @(
    'Transfer repository ownership and show the client where code, issues, releases, and deployment instructions live.',
    'Provide setup instructions, architecture/data-flow notes, environment-variable names, migration steps, and an operations runbook. Never include secret values in the handbook.',
    'Train the owner and staff on product/content editing, bookings or orders, refunds/cancellations, roles, and common recovery tasks.',
    'Document hosting, domain, database, payment, email, storage, and monitoring vendors, account owners, renewal dates, and support links.',
    'Agree update cadence, backup frequency, restore-test schedule, monitoring checks, vulnerability response, support hours, response targets, and fees.',
    'Define incident steps: who is contacted, how access is contained, how logs and evidence are preserved, how the service is restored, and who decides whether notification is required.',
    'At contract end, agree how access, data export, account ownership, and deletion of developer copies will be handled.'
  )) { Add-Bullet $x }

  Add-Text 'Business model planning matrix', 'Heading 1'
  Add-Table @('Model','Important workflows','Special considerations') @(
    ,@('Online shop','Browse products; manage variants and inventory; cart; checkout; shipment; order tracking; cancellation/refund.','Accurate server-side prices, stock race conditions, tax and delivery rules, payment-provider callbacks, fraud and return policy.')
    ,@('Gym or studio','View membership; schedule classes; reserve/cancel; join waitlist; manage attendance; staff roster.','Capacity and duplicate booking protection, recurring billing, cancellation windows, member status, and possible health-related data.')
    ,@('Organization','Explain services; accept enquiries/applications; route requests; staff portal; publish updates.','Data minimization, spam controls, document access, privacy notices, approval workflow, and retention/deletion rules.')
    ,@('Appointment business','Service selection; staff/time selection; booking; reminders; rescheduling; cancellation.','Timezone correctness, availability races, double-booking prevention, reminder consent, and deposit/refund rules.')
  )
  Add-Text 'For every model, identify the owner of each workflow, the authoritative source of data, the failure behavior, and the acceptance test.'

  Add-Text 'Definition of done for a client website', 'Heading 1'
  foreach ($x in @(
    'The client-approved scope is delivered or the remaining work is listed and accepted in writing.',
    'Critical journeys work end to end in staging and production; permissions and validation are enforced server-side.',
    'No known critical security issue remains open. High-risk exceptions have an owner and an explicit remediation plan.',
    'The production configuration uses real services and keys, not demo services or test modes.',
    'Backups, restore instructions, monitoring, support ownership, and rollback or recovery steps are documented.',
    'The client owns or controls the agreed accounts, code, data, domain, and billing relationships.',
    'Staff training, setup guide, operations runbook, and maintenance agreement are complete.',
    'The client has accepted the release and understands unresolved limitations and future costs.'
  )) { Add-Bullet $x }

  Add-Text 'Reusable templates', 'Heading 1'
  Add-Text 'Client discovery notes', 'Heading 2'
  Add-Text 'Business name and contact: ________________________________________________'
  Add-Text 'Business goal and current process: __________________________________________'
  Add-Text 'Primary users and tasks: __________________________________________________'
  Add-Text 'Must-have launch workflows: _______________________________________________'
  Add-Text 'External services and account owners: _______________________________________'
  Add-Text 'Data collected and sensitivity: ______________________________________________'
  Add-Text 'Customer locations and possible legal requirements: __________________________'
  Add-Text 'Content owner and approval contact: ________________________________________'
  Add-Text 'Budget, launch target, decision-maker: ______________________________________'
  Add-Text 'Success measures: ________________________________________________________'
  Add-Text 'Risks, assumptions, open questions: _________________________________________'
  Add-Text 'Scope and acceptance statement', 'Heading 2'
  Add-Text 'Feature/workflow: ________________________________________________________'
  Add-Text 'User role: __________________________ Starting state: ________________________'
  Add-Text 'Expected result: __________________________________________________________'
  Add-Text 'Validation and failure behavior: ____________________________________________'
  Add-Text 'Acceptance evidence and approver: __________________________________________'
  Add-Text 'Excluded behavior or dependencies: _________________________________________'
  Add-Text 'Change request record', 'Heading 2'
  Add-Text 'Requested change and reason: ______________________________________________'
  Add-Text 'Effect on features, price, schedule, risk, and testing: __________________________'
  Add-Text 'Client decision and date: __________________ Developer decision: _______________'
  Add-Text 'Handover record', 'Heading 2'
  Add-Text 'Repository and owner: _____________________ Production URL: __________________'
  Add-Text 'Hosting/database/provider accounts and owners: _________________________________'
  Add-Text 'Backup/restore location and last restore test: __________________________________'
  Add-Text 'Support contact, hours, response targets: _____________________________________'
  Add-Text 'Known limitations, accepted risks, deferred work: ______________________________'
  Add-Text 'Training completed and client approver: ______________________________________'

  Add-Text 'Common mistakes to avoid', 'Heading 1'
  foreach ($x in @(
    'Starting with attractive screens before understanding the actual workflow and data.',
    'Promising “100% secure,” unlimited scope, or a deadline before integrations and approvals are understood.',
    'Trusting browser totals, hidden controls, or client-side role checks for a business-critical decision.',
    'Storing card data, exposing secrets, logging credentials, or reusing production data in demos.',
    'Launching without testing permission boundaries, failures, backups, recovery, and the real production configuration.',
    'Using accounts owned only by the developer, then leaving the client unable to control billing, domain, or access.',
    'Treating go-live as the end of the project without maintenance, monitoring, and incident contacts.'
  )) { Add-Bullet $x }

  Add-Text 'Standards and reference reading', 'Heading 1'
  Add-Text 'Use standards as working references, not as a claim that the project is certified. Confirm current editions and applicability when the project starts.'
  foreach ($x in @(
    'OWASP Application Security Verification Standard (ASVS) 5.0.0: https://owasp.org/www-project-application-security-verification-standard/',
    'OWASP Top 10:2025: https://owasp.org/Top10/2025/',
    'NIST Secure Software Development Framework, SP 800-218: https://csrc.nist.gov/pubs/sp/800/218/final',
    'OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
    'OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
    'OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',
    'Next.js environment variables: https://nextjs.org/docs/app/guides/environment-variables',
    'PCI Security Standards Council FAQ on e-commerce SAQ A scripts: https://www.pcisecuritystandards.org/faqs/1588/'
  )) { Add-Bullet $x }

  if ($doc.TablesOfContents.Count -gt 0) { $doc.TablesOfContents.Item(1).Update() }
  $doc.Fields.Update() | Out-Null
  $doc.SaveAs2($outputPath, 16)
  $doc.Close()
  $word.Quit()
  Write-Output "Created $outputPath"
}
catch {
  if ($doc) { $doc.Close(0) }
  if ($word) { $word.Quit() }
  throw
}
