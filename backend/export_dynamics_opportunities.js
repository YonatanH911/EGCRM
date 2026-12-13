/* Run in DevTools while signed in to Dynamics. All requests are read-only GETs. */
(async () => {
  const origin = location.origin;
  const clientUrl = globalThis.Xrm?.Utility?.getGlobalContext?.().getClientUrl?.() || origin;
  const api = new URL(`${clientUrl.replace(/\/$/, "")}/api/data/v9.2/`);
  if (api.origin !== origin) throw new Error("Open this script on the Dynamics organization tab.");

  const formatted = "OData.Community.Display.V1.FormattedValue";
  const lookupType = "Microsoft.Dynamics.CRM.lookuplogicalname";
  const guidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const headers = {
    Accept: "application/json",
    "OData-MaxVersion": "4.0",
    "OData-Version": "4.0",
    Prefer: `odata.include-annotations="${formatted},${lookupType}",odata.maxpagesize=500`,
  };

  async function get(path) {
    const url = new URL(path, api);
    if (url.origin !== origin || !url.pathname.startsWith(api.pathname)) {
      throw new Error("Refused a URL outside the current Dynamics API.");
    }
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url.href, { method: "GET", credentials: "same-origin", redirect: "error", headers });
      if (response.status === 429 && attempt < 2) {
        const seconds = Number(response.headers.get("Retry-After")) || 5;
        await new Promise(resolve => setTimeout(resolve, Math.max(1, Math.min(seconds, 30)) * 1000));
        continue;
      }
      if (!response.ok) throw new Error(`Dynamics request failed: HTTP ${response.status}.`);
      return response.json();
    }
  }

  async function list(path) {
    const rows = [];
    const seen = new Set();
    while (path) {
      if (seen.has(path)) throw new Error("Dynamics returned a repeated page link.");
      seen.add(path);
      const result = await get(path);
      if (!Array.isArray(result.value)) throw new Error("Dynamics did not return a record list.");
      for (const row of result.value) rows.push(row);
      path = result["@odata.nextLink"];
    }
    return rows;
  }

  const attributes = await list("EntityDefinitions(LogicalName='opportunity')/Attributes?$select=LogicalName,DisplayName,AttributeType,IsValidForRead");
  const readable = new Set(attributes.filter(field => field.IsValidForRead !== false).map(field => field.LogicalName));
  for (const field of ["opportunityid", "name", "statecode", "createdon"]) {
    if (!readable.has(field)) throw new Error(`A required opportunity column is unavailable: ${field}.`);
  }
  const stakeholders = attributes.find(field => readable.has(field.LogicalName) && field.AttributeType === "Boolean" &&
    (field.DisplayName?.UserLocalizedLabel?.Label || "").toLowerCase() === "identify stakeholders")?.LogicalName
    || ["identifystakeholders", "identifycustomercontacts"].find(field => readable.has(field));
  const fields = [
    "opportunityid", "name", "createdon", "statecode", "statuscode", "salesstage", "stepname",
    "estimatedclosedate", "estimatedvalue", "opportunityratingcode", "emailaddress", "description",
    "purchasetimeframe", "purchaseprocess", "budgetamount", "customerneed", "proposedsolution",
    "identifycompetitors", "identifypursuitteam", "developproposal", "completeinternalreview", "presentproposal",
    "completefinalproposal", "presentfinalproposal", "finaldecisiondate", "sendthankyounote", "filedebrief",
    "_parentaccountid_value", "_parentcontactid_value", "_customerid_value", "_transactioncurrencyid_value",
  ];
  if (stakeholders) fields.push(stakeholders);
  const selected = [...new Set(fields)].filter(field => readable.has(field.replace(/^_(.*)_value$/, "$1")));
  const expand = readable.has("transactioncurrencyid") ? "&$expand=transactioncurrencyid($select=isocurrencycode)" : "";
  const records = await list(`opportunities?$select=${selected.join(",")}&$orderby=opportunityid${expand}`);

  let stageReadFailures = 0;
  const open = records.filter(record => record.statecode === 0);
  if (open.length) {
    let stages = new Map();
    try {
      stages = new Map((await list("processstages?$select=processstageid,stagename,stagecategory"))
        .map(stage => [stage.processstageid.toLowerCase(), stage]));
    } catch (error) {
      console.warn("Could not read the stage catalog; available opportunity stage fields will still be exported.", error.message);
    }
    let next = 0;
    async function readStages() {
      while (next < open.length) {
        const record = open[next++];
        try {
          if (!guidPattern.test(record.opportunityid)) throw new Error("Invalid opportunity GUID.");
          const result = await get(`RetrieveProcessInstances(EntityId=${record.opportunityid},EntityLogicalName='opportunity')`);
          const active = result.value?.[0];
          const id = active?.processstageid || active?._processstageid_value || active?._activestageid_value;
          const stage = typeof id === "string" && stages.get(id.toLowerCase());
          if (stage) record.egcrm_process_stage = { name: stage.stagename, category: stage.stagecategory };
          else stageReadFailures++;
        } catch {
          stageReadFailures++;
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(open.length, 3) }, readStages));
  }

  const stamp = new Date().toISOString();
  const payload = {
    format: "egcrm-dynamics-opportunities-v1", exported_at: stamp, read_only: true,
    count: records.length, stage_read_failures: stageReadFailures, selected_fields: selected,
    stakeholders_attribute: stakeholders ?? null, records,
  };
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: "application/json" }));
  link.href = url;
  link.download = `dynamics_opportunities_${stamp.replace(/[:.]/g, "-")}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  console.log(`Exported ${records.length} opportunities (${open.length} open). Process stage not resolved for ${stageReadFailures} open records; their other fields were exported.`);
})().catch(error => console.error("Opportunities export stopped:", error.message));
