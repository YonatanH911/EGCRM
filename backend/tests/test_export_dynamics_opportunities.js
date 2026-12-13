const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

async function main() {
  const script = fs.readFileSync(path.join(__dirname, "..", "export_dynamics_opportunities.js"), "utf8");
  const id = "e8f54972-1cef-4c5f-bfc5-cf0fde3f0001";
  const stageId = "e8f54972-1cef-4c5f-bfc5-cf0fde3f0002";
  const origin = "https://crm.example";
  const nextPage = `${origin}/api/data/v9.2/opportunities?$skiptoken=fixture`;
  const requests = [];
  let download;
  let payload;
  await vm.runInNewContext(script, {
    location: { origin },
    URL: class extends URL {
      static createObjectURL(blob) { payload = JSON.parse(blob.data); return "blob:test"; }
      static revokeObjectURL() {}
    },
    Blob: class { constructor(parts) { this.data = parts.join(""); } },
    document: { createElement: () => ({ click() { download = this.download; } }) },
    console: { log() {}, warn() {}, error(message) { throw new Error(message); } },
    setTimeout: callback => callback(),
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      const route = new URL(url);
      let value;
      let next;
      if (route.pathname.includes("EntityDefinitions")) {
        value = ["opportunityid", "name", "createdon", "statecode", "emailaddress", "customerid", "transactioncurrencyid",
          "customerneed", "identifycustomercontacts"].map(LogicalName => ({ LogicalName, IsValidForRead: true }));
      } else if (route.searchParams.has("$skiptoken")) {
        assert.equal(url, nextPage);
        value = [{ opportunityid: stageId, name: "Closed fixture", statecode: 1 }];
      } else if (route.pathname.endsWith("/opportunities")) {
        assert.match(route.searchParams.get("$expand"), /isocurrencycode/);
        assert.match(route.searchParams.get("$select"), /_customerid_value/);
        value = [{ opportunityid: id, name: "Open fixture", statecode: 0, customerneed: "Notes" }];
        next = nextPage;
      } else if (route.pathname.endsWith("/processstages")) {
        value = [{ processstageid: stageId, stagename: "Develop", stagecategory: 1 }];
      } else if (route.pathname.includes(`RetrieveProcessInstances(EntityId=${id},`)) {
        value = [{ processstageid: stageId }];
      } else {
        throw new Error(`Unexpected URL: ${url}`);
      }
      return { ok: true, json: async () => ({ value, "@odata.nextLink": next }) };
    },
  });
  assert.match(download, /^dynamics_opportunities_.*\.json$/);
  assert.equal(payload.format, "egcrm-dynamics-opportunities-v1");
  assert.equal(payload.count, 2);
  assert.deepEqual(payload.records[0].egcrm_process_stage, { name: "Develop", category: 1 });
  assert.equal(payload.records[0].customerneed, "Notes");
  assert.equal(payload.stakeholders_attribute, "identifycustomercontacts");
  assert(requests.every(request => request.method === "GET" && new URL(request.url).origin === origin));
  console.log("Dynamics Opportunities export paging, stages, and read-only requests passed.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
