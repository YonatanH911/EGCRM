# EGCRM Release Notes

## Version 0.3.3 (Latest)

### Activities and Dashboard
- **Activities Due Soon**: Separate active activities due today or tomorrow from activities overdue by up to seven days. Older overdue activities remain available in the Activities list.
- **Overdue dates**: Active overdue activities show a red due date and a warning icon in the Activities list.

### List Filters
- **Live record counts**: All CRM lists show the total by default and the number of matching records when searching or filtering. Sorting alone does not change the count.

## Version 0.3.2

### Opportunities
- **Dynamics JSON import**: Preview and import opportunities with notes, checklists, account and contact links, and currencies. Won and lost opportunities are imported as inactive without creating contracts or overwriting existing edits.

## Version 0.3.1

### Opportunities
- **Ratings**: Sort by Hot, Warm, and Cold by default. The separate Rating filter remains available when changing the sort or when no records match.
- **Contract conversion**: Confirm from Close to create a linked draft contract and move the opportunity to the inactive list. Existing links prevent duplicate conversion.
- **Record actions**: Deactivate, reactivate, or delete opportunities from the editor. Deleting an opportunity leaves its linked contract intact.

## Version 0.3.0

### Opportunities
- **Separate Opportunities workspace**: The eight-column list supports search, sorting, filters, and Excel export. Existing Leads records are preserved separately and are not copied into Opportunities.
- **Opportunity forms**: General Information and Finances sit side by side on wide screens, with a full-width Description below. The forms include customer and contact lookups, estimated close date and revenue, and opportunity ratings.
- **Sales stages**: Develop, Propose, and Close open compact anchored popups. Their notes, checklists, and decision date save independently on the opportunity.

## Version 0.2.14

### Deposits
- **Separate Box and Description fields**: Edit each field independently. The Box column, filter, and Excel export now use the stored Box value. A targeted Dynamics import can fill missing values without replacing existing EGCRM data.

## Version 0.2.13

### Exports
- **Styled Excel Workbooks**: Export the current view to `.xlsx` with blue headers, frozen header rows, and alternating row colors. Dashboard sections are exported to separate tabs.

## Version 0.2.12

### Filters and Sorting
- **Date Filters**: Filter the dashboard and CRM lists by a selected date field using Before or After. Excel exports respect the date filter.
- **Sort Controls**: Widened the sort control and made longer labels wrap. On phones, the sidebar uses an icon rail to leave more room for the controls.

## Version 0.2.11

### Exports
- **Export to Excel**: Download the dashboard or any CRM list as a CSV with the current view's data, filters, and sort order. Hidden fields and action controls are not exported.

## Version 0.2.10

### Release Operations
- **Production Readiness Reports**: Deployments can email a report after a new major or minor release starts. The report checks the served version, CRM login, and whether baseline records or tracked fields have gone missing.

## Version 0.2.9

### Server Maintenance
- **Service Controls**: Replaced the older launchers with one PM2 command for starting, stopping, restarting, and checking EGCRM.
- **Database Backups**: Added compressed exports and restores that require destination confirmation and back up the destination before applying SQL.

## Version 0.2.8

### Data Integrity
- **Account Field Recovery**: Added a guarded migration that restores blank website, phone, description, and address fields from each account's mapped Dynamics record without overwriting existing EGCRM values.

## Version 0.2.7

### Bug Fixes
- **Legacy Contact Compatibility**: Contact responses now preserve malformed historical Dynamics email text without causing Contracts, Activities, or other contact-dependent views to fail. New and edited contacts still require valid email addresses.

## Version 0.2.6

### Data Integrity
- **Dynamics Record Recovery**: Added guarded migrations that separate distinct Dynamics records previously merged by duplicate names, contact emails, contract titles, or deposit numbers.
- **Complete Snapshot Validation**: Added a read-only full Dynamics exporter and coverage checks for accounts, contacts, contracts, vaults, deposits, and their relationships.
- **Safer Future Imports**: Excel imports now claim each matched CRM row once, preventing multiple Dynamics GUIDs from silently sharing one local record.

## Version 2.1

### New Features & Enhancements
- **Intelligent Data Linking**: Revolutionized the Accounts dashboard by replacing static text fields (like Industry) with dynamic, interactive dropdowns. Users can now seamlessly link and unlink related Contacts and Deposits directly from an Account page.
- **Unified Data Importer**: Consolidated multiple independent Excel import scripts into `import_excel_exports.py`, which processes dependencies in order and supports active and inactive Dynamics exports.

## Version 2.0

### New Features & Enhancements
- **Light/Dark Mode Theme**: Introduced a comprehensive theme switching system using Next.js and Tailwind CSS. Added seamless color inversion across the entire app via a new settings toggle.
- **Enhanced Settings UI**: Remodeled the UI dropdown menu and removed the unused language selection options for a cleaner user experience.
- **Hebrew Database Support**: Converted the database tables and connection strings to `utf8mb4` encoding to natively support full Hebrew text and emojis without crashing.
- **Vault & Deposit Management**: Upgraded the forms and data handling for creating properties in the Vault and Deposit modules.
- **Role-Based Activities Board**: Replaced the standard table view in the activities dashboard with an interactive Kanban Board layout for Sales users, providing a visual representation of tasks by status.

### Bug Fixes
- **API Proxy Routing**: Fixed Nginx proxy misconfigurations by removing trailing slashes from FastAPI backend routes, resolving persistent 404 errors during creation requests.
- **Git Security**: Cleaned up the repository by properly untracking sensitive database properties and expanding `.gitignore` rules.
