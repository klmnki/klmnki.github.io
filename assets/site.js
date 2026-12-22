const programmeIndex = document.querySelector("[data-workbench-slugs]");
if (programmeIndex) {
  const oldAddress = new URL(location.href);
  const format = oldAddress.searchParams.get("format");
  const moved = programmeIndex.dataset.workbenchSlugs.split(" ");
  if (format === "Tools" || moved.includes(oldAddress.hash.slice(1))) {
    const destination = new URL("workbench.html", oldAddress);
    destination.search = oldAddress.search;
    destination.hash = oldAddress.hash;
    if (format === "Tools") destination.searchParams.delete("format");
    location.replace(destination.href);
  } else if (format === "Programmes" && location.protocol !== "file:") {
    oldAddress.searchParams.delete("format");
    history.replaceState(null, "", oldAddress);
  }
}

if (document.querySelector(".leadership-home")) {
  function openArchivedPublication() {
    if (location.hash.startsWith("#selected-") && !document.getElementById(location.hash.slice(1))) {
      const publication = new URL("library.html", location.href);
      publication.hash = location.hash;
      location.replace(publication.href);
    }
  }
  openArchivedPublication();
  window.addEventListener("hashchange", openArchivedPublication);
}

const controls = document.querySelector(".controls");
if (controls) {
  const search = document.querySelector("#search");
  const records = [...document.querySelectorAll("#records .record")];
  const groups = [...document.querySelectorAll("[data-collection-group]")];
  const filters = [...controls.querySelectorAll("[data-filter]")];
  const count = document.querySelector(".entry-count");
  const empty = document.querySelector("#empty");
  let category = "all";

  function normalize(value) {
    return value.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase().trim();
  }
  const corpus = records.map(record => normalize(record.textContent));

  function update(syncUrl) {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    let visible = 0;
    records.forEach((record, i) => {
      const match = (category === "all" || category === record.dataset.kind) &&
        terms.every(term => corpus[i].includes(term));
      record.hidden = !match;
      if (match) visible++;
    });
    groups.forEach(group => { group.hidden = !group.querySelector(".record:not([hidden])"); });
    filters.forEach(button => button.setAttribute("aria-pressed", String(category === button.dataset.filter)));
    count.textContent = visible === 1 ? "1 entry" : visible + " entries";
    empty.hidden = visible > 0;
    if (syncUrl && location.protocol !== "file:") {
      const url = new URL(location.href);
      if (search.value.trim()) url.searchParams.set("q", search.value.trim());
      else url.searchParams.delete("q");
      if (category !== "all") url.searchParams.set("format", category);
      else url.searchParams.delete("format");
      history.replaceState(null, "", url);
    }
  }

  function readLocation() {
    const params = new URLSearchParams(location.search);
    search.value = params.get("q") || "";
    const format = params.get("format");
    category = filters.some(button => button.dataset.filter === format) ? format : "all";
    if (controls.matches(".tool-finder") && (search.value.trim() || category !== "all")) controls.open = true;
    update(false);
  }
  controls.hidden = false;
  readLocation();
  window.addEventListener("pageshow", readLocation);
  window.addEventListener("popstate", readLocation);
  search.addEventListener("input", () => update(true));
  filters.forEach(button => button.addEventListener("click", () => {
    category = button.dataset.filter;
    update(true);
  }));
  document.querySelector("#clear").addEventListener("click", () => {
    category = "all";
    search.value = "";
    update(true);
    if (controls.matches(".tool-finder")) controls.open = true;
    search.focus();
  });
}

// Assign a broad source in the browser. The request contains only this label and the page path.
function referralSource() {
  const campaign = new URLSearchParams(location.search).get("utm_source");
  let referrer;
  try {
    referrer = document.referrer ? new URL(document.referrer) : null;
  } catch {
    return "other";
  }
  if (referrer?.origin === location.origin) return "internal";
  const source = (campaign || referrer?.hostname || "").trim().toLowerCase();
  if (!source) return "direct";
  const belongsTo = host => source === host || source.endsWith("." + host);
  if (belongsTo("chatgpt.com") || belongsTo("chat.openai.com") || source === "chatgpt") return "chatgpt";
  if (belongsTo("claude.ai") || source === "claude") return "claude";
  if (belongsTo("perplexity.ai") || source === "perplexity") return "perplexity";
  if (belongsTo("gemini.google.com") || source === "gemini") return "gemini";
  if (belongsTo("copilot.microsoft.com") || belongsTo("copilot.com") || source === "copilot") return "copilot";
  if (belongsTo("linkedin.com") || belongsTo("lnkd.in") || source === "linkedin") return "linkedin";
  if (belongsTo("bing.com") || source === "bing") return "bing";
  if (source === "google" || /^(?:www\.)?google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(source)) return "google";
  return "other";
}

function countPortfolioView() {
  if (location.origin !== "https://klmnki.github.io" || window.top !== window.self) return;
  if (navigator.globalPrivacyControl || navigator.doNotTrack === "1" || navigator.webdriver) return;
  if (document.visibilityState !== "visible") {
    document.addEventListener("visibilitychange", countPortfolioView, {once: true});
    return;
  }
  const page = location.pathname === "/index.html" ? "/" : location.pathname;
  fetch("https://klmnki-portfolio-metrics.netlify.app/count", {
    method: "POST",
    mode: "cors",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    body: JSON.stringify({page, source: referralSource()}),
  }).catch(() => {});
}

window.addEventListener("load", countPortfolioView, {once: true});
