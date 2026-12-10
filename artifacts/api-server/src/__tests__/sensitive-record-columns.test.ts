import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  insuranceAgencyConnectionsTable,
  insuranceCallLogsTable,
  insuranceClientsTable,
  insurancePoliciesTable,
  investorLeadsTable,
  businessTasksTable,
  applicantsTable,
  staffTable,
  employeePerformanceNotesTable,
  announcementsTable,
  invoicesTable,
  contractsTable,
  referralInvitesTable,
  notificationsTable,
  ticketCommentsTable,
  ticketsTable,
  estimatesTable,
  timeEntriesTable,
  vendorsTable,
  organizationsTable,
  usersTable,
  realBankConnectionsTable,
  botTradingAccountsTable,
  botBrokerConnectionsTable,
  secretaryConfigTable,
  privateResumeDataTable,
} from "@workspace/db/schema";

type TextDriverColumn = {
  mapToDriverValue(value: string): unknown;
  mapFromDriverValue(value: unknown): unknown;
};

type IntegerDriverColumn = {
  mapToDriverValue(value: number): unknown;
  mapFromDriverValue(value: unknown): unknown;
};

const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

const sensitiveColumns: Array<[string, TextDriverColumn]> = [
  ["ticket subject", ticketsTable.subject],
  ["ticket description", ticketsTable.description],
  ["ticket submitter email", ticketsTable.submittedByEmail],
  ["ticket submitter name", ticketsTable.submittedByName],
  ["ticket comment", ticketCommentsTable.body],
  ["notification title", notificationsTable.title],
  ["notification body", notificationsTable.body],
  ["investor lead name", investorLeadsTable.name],
  ["investor lead email", investorLeadsTable.email],
  ["investor lead company", investorLeadsTable.company],
  ["investor lead investment range", investorLeadsTable.investmentRange],
  ["investor lead message", investorLeadsTable.message],
  ["insurance agency name", insuranceAgencyConnectionsTable.agencyName],
  ["insurance agency NPN", insuranceAgencyConnectionsTable.npn],
  ["insurance client first name", insuranceClientsTable.firstName],
  ["insurance client last name", insuranceClientsTable.lastName],
  ["insurance client email", insuranceClientsTable.email],
  ["insurance client phone", insuranceClientsTable.phone],
  ["insurance client date of birth", insuranceClientsTable.dateOfBirth],
  ["insurance client state", insuranceClientsTable.state],
  ["insurance client ZIP code", insuranceClientsTable.zipCode],
  ["insurance policy number", insurancePoliciesTable.policyNumber],
  ["insurance policy name", insurancePoliciesTable.planName],
  ["insurance policy type", insurancePoliciesTable.planType],
  ["insurance policy effective date", insurancePoliciesTable.effectiveDate],
  ["insurance policy termination date", insurancePoliciesTable.terminationDate],
  ["insurance policy cancellation reason", insurancePoliciesTable.cancelReason],
  ["insurance policy notes", insurancePoliciesTable.notes],
  ["insurance policy external ID", insurancePoliciesTable.externalId],
  ["insurance call SID", insuranceCallLogsTable.callSid],
  ["insurance caller phone", insuranceCallLogsTable.callerPhone],
  ["insurance call transcript", insuranceCallLogsTable.transcript],
  ["employee name", timeEntriesTable.employeeName],
  ["time-entry project", timeEntriesTable.project],
  ["time-entry description", timeEntriesTable.description],
  ["estimate client name", estimatesTable.clientName],
  ["estimate client email", estimatesTable.clientEmail],
  ["estimate notes", estimatesTable.notes],
  ["estimate line items", estimatesTable.lineItems],
  ["vendor name", vendorsTable.name],
  ["vendor contact name", vendorsTable.contactName],
  ["vendor email", vendorsTable.email],
  ["vendor phone", vendorsTable.phone],
  ["vendor address", vendorsTable.address],
  ["vendor website", vendorsTable.website],
  ["vendor tax ID", vendorsTable.taxId],
  ["vendor notes", vendorsTable.notes],
  ["business task title", businessTasksTable.title],
  ["business task description", businessTasksTable.description],
  ["business task assignee", businessTasksTable.assignee],
  ["business task project", businessTasksTable.project],
  ["business task tags", businessTasksTable.tags],
  ["announcement author", announcementsTable.authorName],
  ["announcement title", announcementsTable.title],
  ["announcement content", announcementsTable.content],
  ["invoice client name", invoicesTable.clientName],
  ["invoice client email", invoicesTable.clientEmail],
  ["invoice client address", invoicesTable.clientAddress],
  ["invoice number", invoicesTable.invoiceNumber],
  ["invoice notes", invoicesTable.notes],
  ["invoice terms", invoicesTable.terms],
  ["contract party A", contractsTable.partyA],
  ["contract party B", contractsTable.partyB],
  ["contract terms", contractsTable.terms],
  ["contract scope", contractsTable.scope],
  ["contract compensation", contractsTable.compensation],
  ["contract jurisdiction", contractsTable.jurisdiction],
  ["contract extra clauses", contractsTable.extraClauses],
  ["referral target email", referralInvitesTable.targetEmail],
  ["referral target phone", referralInvitesTable.targetPhone],
  ["referral note", referralInvitesTable.note],
  ["applicant name", applicantsTable.name],
  ["applicant email", applicantsTable.email],
  ["applicant resume notes", applicantsTable.resumeNotes],
  ["staff member name", staffTable.name],
  ["staff member email", staffTable.email],
  ["staff member phone", staffTable.phone],
  ["staff member offboarding notes", staffTable.offboardingNotes],
  ["employee performance note", employeePerformanceNotesTable.note],
  ["organization business address", organizationsTable.businessAddress],
  ["organization contact email", organizationsTable.contactEmail],
  ["organization contact phone", organizationsTable.contactPhone],
  ["account first name", usersTable.firstName],
  ["account last name", usersTable.lastName],
  ["Schwab account hash", botTradingAccountsTable.schwabAccountHash],
  ["Schwab account number", botTradingAccountsTable.schwabAccountNumber],
  ["broker account identifier", botBrokerConnectionsTable.accountIdentifier],
  ["Plaid item identifier", realBankConnectionsTable.itemId],
  ["bank institution identifier", realBankConnectionsTable.institutionId],
  ["bank institution name", realBankConnectionsTable.institutionName],
  ["bank connection error", realBankConnectionsTable.lastError],
  ["Pablo call greeting", secretaryConfigTable.greetingScript],
  ["Pablo call screening rules", secretaryConfigTable.screeningRules],
  ["Pablo call routing instructions", secretaryConfigTable.routingInstructions],
  ["Pablo call forwarding number", secretaryConfigTable.forwardToNumber],
];

const sensitiveIntegerColumns: Array<[string, IntegerDriverColumn]> = [
  ["cached real-bank total", realBankConnectionsTable.cachedTotalUsdCents],
  ["broker cached balance", botTradingAccountsTable.cachedBalance],
  ["broker cached equity", botTradingAccountsTable.cachedEquity],
  ["broker daily P&L", botTradingAccountsTable.dailyPnl],
  ["multi-broker cached balance", botBrokerConnectionsTable.cachedBalanceNative],
  ["multi-broker cached equity", botBrokerConnectionsTable.cachedEquityNative],
  ["multi-broker daily P&L", botBrokerConnectionsTable.dailyPnlNative],
];

describe("sensitive record database columns", () => {
  beforeEach(() => {
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
      "test-key": Buffer.alloc(32, 19).toString("base64"),
    });
    process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "test-key";
  });

  afterEach(() => {
    if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
    else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;

    if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
    else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
  });

  it.each(sensitiveColumns)("%s encrypts new values and transparently reads legacy text", (_label, column) => {
    const plaintext = "Confidential example content";
    const stored = column.mapToDriverValue(plaintext);
    expect(typeof stored).toBe("string");
    expect(stored).toMatch(/^app:v2:/);
    expect(stored).not.toContain(plaintext);
    expect(column.mapFromDriverValue(stored)).toBe(plaintext);
    expect(column.mapFromDriverValue("historic plaintext")).toBe("historic plaintext");
  });

  it.each(sensitiveIntegerColumns)("%s encrypts numeric values and preserves legacy reads", (_label, column) => {
    const stored = column.mapToDriverValue(123456);
    expect(typeof stored).toBe("string");
    expect(stored).toMatch(/^app:v2:/);
    expect(stored).not.toContain("123456");
    expect(column.mapFromDriverValue(stored)).toBe(123456);
    expect(column.mapFromDriverValue("123456")).toBe(123456);
    expect(column.mapFromDriverValue(123456)).toBe(123456);
    expect(() => column.mapFromDriverValue("app:v2:broken")).toThrow();
    expect(() => column.mapToDriverValue(1.5)).toThrow();
  });

  it("rejects ciphertext swapped between protected fields", () => {
    const stored = ticketsTable.subject.mapToDriverValue("Private ticket subject");
    expect(() => ticketsTable.description.mapFromDriverValue(stored)).toThrow();
  });

  it("preserves null values in optional encrypted fields", () => {
    expect(investorLeadsTable.company.mapToDriverValue(null as unknown as string)).toBeNull();
    expect(investorLeadsTable.company.mapFromDriverValue(null)).toBeNull();
    expect(organizationsTable.contactEmail.mapToDriverValue(null as unknown as string)).toBeNull();
    expect(organizationsTable.businessAddress.mapFromDriverValue(null)).toBeNull();
    expect(usersTable.firstName.mapToDriverValue(null as unknown as string)).toBeNull();
    expect(usersTable.lastName.mapFromDriverValue(null)).toBeNull();
  });

  it("encrypts structured insurance call details while preserving the JSON value", () => {
    const details = { symptoms: ["example"], followUp: "private" };
    const serializedDbValue = insuranceCallLogsTable.extractedInfo.mapToDriverValue(details);
    expect(typeof serializedDbValue).toBe("string");
    const driverValue = JSON.parse(serializedDbValue as string) as string;
    expect(driverValue).toMatch(/^app:v2:/);
    expect(insuranceCallLogsTable.extractedInfo.mapFromDriverValue(driverValue)).toEqual(details);
    expect(insuranceCallLogsTable.extractedInfo.mapFromDriverValue(details)).toEqual(details);
  });

  it("encrypts invoice line items while preserving their JSON value", () => {
    const lineItems = [{ description: "private service", quantity: 2, rate: 125 }];
    const serializedDbValue = invoicesTable.lineItems.mapToDriverValue(lineItems);
    expect(typeof serializedDbValue).toBe("string");
    const driverValue = JSON.parse(serializedDbValue as string) as string;
    expect(driverValue).toMatch(/^app:v2:/);
    expect(invoicesTable.lineItems.mapFromDriverValue(driverValue)).toEqual(lineItems);
    expect(invoicesTable.lineItems.mapFromDriverValue(lineItems)).toEqual(lineItems);
  });

  it("encrypts real bank snapshots as one authenticated JSON value", () => {
    const accounts = [{
      accountId: "provider-account-id",
      name: "Personal checking",
      officialName: "Checking account",
      mask: "1234",
      type: "depository",
      subtype: "checking",
      currency: "USD",
      balanceCurrent: 1200.5,
      balanceAvailable: 1100,
    }];
    const storedJson = realBankConnectionsTable.accounts.mapToDriverValue(accounts);
    const storedEnvelope = JSON.parse(storedJson as string) as string;
    expect(storedEnvelope).toMatch(/^app:v2:/);
    expect(storedEnvelope).not.toContain("provider-account-id");
    expect(storedEnvelope).not.toContain("1200.5");
    expect(realBankConnectionsTable.accounts.mapFromDriverValue(storedEnvelope)).toEqual(accounts);
    expect(realBankConnectionsTable.accounts.mapFromDriverValue(accounts)).toEqual(accounts);
  });

  it("encrypts resume builder and job-prep data with separate field contexts", () => {
    const resume = { contact: { email: "private@example.test" }, summary: "Private career history" };
    const storedJson = privateResumeDataTable.resumeBuilderData.mapToDriverValue(resume);
    const storedEnvelope = JSON.parse(storedJson as string) as string;
    expect(storedEnvelope).toMatch(/^app:v2:/);
    expect(storedEnvelope).not.toContain("private@example.test");
    expect(privateResumeDataTable.resumeBuilderData.mapFromDriverValue(storedEnvelope)).toEqual(resume);

    const storedText = privateResumeDataTable.jobCommandResume.mapToDriverValue("Private job history");
    expect(storedText).toMatch(/^app:v2:/);
    expect(storedText).not.toContain("Private job history");
    expect(privateResumeDataTable.jobCommandResume.mapFromDriverValue(storedText)).toBe("Private job history");
    expect(() => privateResumeDataTable.resumeBuilderData.mapFromDriverValue(storedText)).toThrow();
  });

  it("stores referral address indexes as keyed digests rather than raw addresses", () => {
    const email = "friend@example.test";
    const phone = "+14155550123";
    const storedEmailIndex = referralInvitesTable.targetEmailIndex.mapToDriverValue(email);
    const storedPhoneIndex = referralInvitesTable.targetPhoneIndex.mapToDriverValue(phone);
    expect(storedEmailIndex).toMatch(/^[A-Za-z0-9_-]+:[a-f0-9]{64}$/);
    expect(storedPhoneIndex).toMatch(/^[A-Za-z0-9_-]+:[a-f0-9]{64}$/);
    expect(storedEmailIndex).not.toContain(email);
    expect(storedPhoneIndex).not.toContain(phone);
  });
});
