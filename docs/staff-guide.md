# Staff guide

The admin area is at `/admin`. Sign in at `/login`.

## Roles

| Role | Can do |
| --- | --- |
| **Superadmin** | Everything, for every ministry. Also: add ministries and change vote numbers, manage user accounts, run tender imports |
| **Ministry admin** | Everything for **one** ministry (its vote): projects, commitments, documents, awards, bids, moderation |
| **Citizen** | Public site, reports, job applications and subcontract quotes |

The first superadmin is created from the command line (see [Setup and hosting](setup-and-hosting.md)).
After that, a superadmin creates staff accounts under **Admin → Users**, or turns an existing
account into a ministry admin.

Every admin action is checked on the server, so hiding a page isn't what keeps data safe.
Ministry staff can't bid on their own ministry's work.

## Daily tasks

### Projects
**New project** creates a project under a budget vote. Fill in:
- the tender number;
- the contractor (pick an existing one or add a new one);
- the estimate, the amount awarded and the amount paid;
- progress and status;
- the **contract period**: start and promised completion. Without these dates the site can't
  flag late work.

You can also add jobs and subcontracts here. Keep their ids when editing (the form does this),
because bids point at them.

Post progress updates and photos from the project's admin page.

### Awards: who won each tender
Award notices come in with the daily CPBN import. The winners and amounts are in a scanned PDF,
so the app has an AI read it.

1. **Admin → Awards** lists the notices. "To check" are the ones not yet published.
   - New awards are read automatically in the background, up to 5 per import.
   - For any other notice, click **Read the award with AI** (10–60 seconds).
2. **Step 1, what the AI read**: the winners, amounts and total, plus the app's own checks:
   - the rows add up to the printed total;
   - the figures match the amount written in words;
   - the reference number matches the notice.
3. **Step 2, check and publish**: compare every name and amount with the original document
   ("View the original"). Correct anything wrong, then click **Publish winners**. Names can be
   misread even when every check passes. Nothing is public until you publish, and you can
   **Unpublish**.
4. **Step 3, track delivery** (optional): **Track delivery as a project** opens the new-project form
   prefilled from the notice. Add the contract dates. The public award page then shows progress
   and red flags.

You can also start from **New project → Start from a CPBN award notice**. Each notice can be
tracked by only one project.

### Commitments
File a green / amber / red report for each commitment every quarter, within 30 days of the
quarter ending. The site suggests a rating from the evidence and publicly marks a rating that
disagrees with it.

### Documents
Upload a **public** report or budget document. The AI drafts a summary in which every key point
quotes the document. The app re-checks quotes and figures against the text. Read it, fix it, and
publish by hand. You can always write the summary yourself instead.

Don't upload anything containing personal data or unpublished material. The AI service is a free
tier, and Google may use its input to improve its models.

### Bids
**Bids** shows quotes and job applications for your projects. Applicants' contact details are
private: use them only to respond about that work. Set each one's status as you decide. Mark the
winning quote so its business name shows publicly.

### Updates & reports (moderation)
Hide anything abusive, false or unsafe. Hidden items disappear from public pages and the API.
Photos on hidden updates are visible to moderating staff only.

### Ministries
Keep the allocation, spending, Accounting Officer and achievements up to date. Only superadmins
can renumber a vote.

### Tender imports (superadmin)
The import runs every morning by itself (see [Setup and hosting](setup-and-hosting.md)). You can
also run it by hand here. It's limited to once every few minutes to stay polite to CPBN.

## AI limits

AI use is capped at 20 requests per person per day, and the site has its own daily cap. If the
AI is unavailable or out of quota, every task can still be done by hand.
