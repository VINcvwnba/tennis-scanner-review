const $ = id => document.getElementById(id);
const classes = { ATP: "Pre-filtro ATP", A: "Zero set vinti", B: "Nessun avversario ATP", C: "Dati insufficienti", D: "Set vinto contro ATP" };
const surfaces = { hard: "Cemento", clay: "Terra battuta", grass: "Erba", carpet: "Moquette", indoor: "indoor", outdoor: "outdoor" };
const reasons = { current_atp_points: "Punti ATP presenti", career_coverage_insufficient: "Copertura storica insufficiente", current_atp_unknown: "Ranking corrente indeterminato" };
const filters = ["search", "category", "tournament", "surface", "match-date", "filter"];
let current;
let sort = ["date", 1];

function element(tag, value, css) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (css) node.className = css;
  return node;
}

const dateText = value => value ? value.split("-").reverse().join("/") : "—";
const surfaceText = value => value ? value.split("_").map(piece => surfaces[piece] ?? piece).join(" · ") : "—";
const drawText = value => value === "qualifying" ? "Qualificazioni" : value === "main" ? "Tabellone principale" : "Tabellone non indicato";
const normalize = value => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("it");
const formatTime = match => match.starts_at?.match(/T(\d{2}:\d{2})/)?.[1];

function status(key) {
  return element("span", key ?? "—", "badge badge-" + (Object.hasOwn(classes, key) ? key : "unknown"));
}

export function visibleMatches(matches, values, order) {
  const query = normalize(values.search).trim().split(/\s+/).filter(Boolean);
  return matches.filter(row => {
    const haystack = normalize([row.name, row.tournament, row.category, row.id, row.round, dateText(row.date)].join(" "));
    return query.every(word => haystack.includes(word))
      && ["category", "tournament", "surface", "date"].every(key => !values[key] || row[key] === values[key])
      && (!values.classification || row.athletes.some(player => player.classification === values.classification));
  }).sort((a, b) => order[1] * String(a[order[0]] ?? "").localeCompare(String(b[order[0]] ?? ""), "it", { numeric: true }));
}

function drawChart(counts) {
  const max = Math.max(1, ...Object.values(counts));
  $("chart").replaceChildren(...Object.entries(classes).map(([key, label]) => {
    const button = element("button", null, "bar-row");
    button.type = "button";
    button.setAttribute("aria-pressed", $("filter").value === key);
    button.title = "Filtra: " + label;
    const track = element("span", null, "track");
    const fill = element("span", null, "fill badge-" + key);
    fill.style.setProperty("--size", (counts[key] / max * 100) + "%");
    track.append(fill);
    const caption = element("span", label, "bar-label");
    caption.prepend(status(key));
    button.append(caption, track, element("strong", counts[key], "number"));
    button.onclick = () => {
      $("filter").value = $("filter").value === key ? "" : key;
      render();
      $("chart").querySelectorAll("button")[Object.keys(classes).indexOf(key)]?.focus();
    };
    return button;
  }));
}

function metrics(matchCount, playerCount, counts) {
  $("counts").replaceChildren(...[
    ["Incontri", matchCount], ["Giocatori", playerCount],
    ["Pre-filtro ATP", counts.ATP], ["Dati insufficienti", counts.C],
  ].map(([label, count]) => {
    const tile = element("div", null, "metric");
    tile.append(element("dt", label), element("dd", count));
    return tile;
  }));
}

function sourceLinks(sources) {
  const list = element("div", null, "sources");
  const links = [...new Set(sources)].filter(url => typeof url === "string" && /^https:\/\//i.test(url));
  for (const [index, url] of links.entries()) {
    const link = element("a", "Fonte " + (index + 1));
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    list.append(link);
  }
  return list;
}

function detail(match) {
  $("detail-title").textContent = match.name;
  const meta = [match.tournament, match.category, drawText(match.draw), match.round,
    surfaceText(match.surface), dateText(match.date), formatTime(match)].filter(Boolean);
  const items = [element("p", meta.join(" · "), "muted")];
  const gameSource = sourceLinks([match.source]);
  if (gameSource.childElementCount) items.push(gameSource);
  for (const athlete of match.athletes) {
    const card = element("section", null, "athlete");
    const title = element("h3", athlete.player?.name ?? "Giocatore");
    title.append(" ", status(athlete.classification));
    card.append(title, element("p", classes[athlete.classification] ?? "Esito indeterminato"));
    const atp = athlete.current_atp;
    const profile = [
      athlete.player?.nationality,
      athlete.age_at_fixture != null ? athlete.age_at_fixture + " anni" : null,
      atp?.status === "ranked" ? "ATP " + atp.rank + " · " + atp.points + " punti"
        : atp ? (atp.status === "unranked" ? "ATP: nessun punto verificato" : "Ranking ATP indeterminato") : null,
    ].filter(Boolean);
    if (profile.length) card.append(element("p", profile.join(" · "), "muted"));
    if (athlete.reasons?.length) card.append(element("p", athlete.reasons.map(key => reasons[key] ?? key).join(" · "), "muted"));
    if (athlete.ranked_matches_observed != null) card.append(element("p",
      "Incontri ATP osservati: " + athlete.ranked_matches_observed + " · Set vinti: "
      + (athlete.sets_won_observed ?? "—") + " · Set persi: " + (athlete.sets_lost_observed ?? "—")));
    for (const evidence of athlete.evidence_d ?? []) {
      const sets = evidence.completed_sets?.map(pair =>
        (evidence.players_in_score_order?.[0] === athlete.player?.id ? pair : [...pair].reverse()).join("–")).join(", ");
      card.append(element("p", [dateText(evidence.date), evidence.opponent?.name, sets,
        "Set vinti: " + evidence.sets_won_observed].filter(Boolean).join(" · ")));
      card.append(sourceLinks(evidence.sources ?? []));
    }
    const athleteSources = sourceLinks([athlete.player?.source, atp?.source]);
    if (athleteSources.childElementCount) card.append(athleteSources);
    items.push(card);
  }
  $("detail-content").replaceChildren(...items);
  $("detail").showModal();
}

function rowFor(match) {
  const row = element("tr");
  const button = element("button", match.name, "match-name");
  button.type = "button";
  button.onclick = () => detail(match);
  const date = element("td", dateText(match.date));
  const time = formatTime(match);
  if (time) date.append(element("small", (match.time_status === "not_before" ? "Non prima delle " : "") + time));
  const names = element("td");
  names.append(button, element("small", [match.round, drawText(match.draw)].filter(Boolean).join(" · ")));
  const classification = element("td", null, "classification");
  classification.append(...match.athletes.map(player => status(player.classification)));
  row.append(date, names, element("td", match.tournament ?? "—"), element("td", match.category ?? "—"),
    element("td", surfaceText(match.surface)), classification);
  return row;
}

function render() {
  if (!current) return;
  const values = { search: $("search").value, category: $("category").value, tournament: $("tournament").value,
    surface: $("surface").value, date: $("match-date").value, classification: $("filter").value };
  const rows = visibleMatches(current, values, sort);
  const unique = new Map(rows.flatMap(match => match.players.map((id, index) => [id, match.athletes[index].classification])));
  const counts = Object.fromEntries(Object.keys(classes).map(key => [key, 0]));
  for (const key of unique.values()) if (Object.hasOwn(counts, key)) counts[key]++;
  metrics(rows.length, unique.size, counts);
  // Keep the distribution independent of the selected class so it remains useful as a filter.
  const comparable = visibleMatches(current, { ...values, classification: "" }, sort);
  const distribution = new Map(comparable.flatMap(match => match.players.map((id, index) => [id, match.athletes[index].classification])));
  const chartCounts = Object.fromEntries(Object.keys(classes).map(key => [key, 0]));
  for (const key of distribution.values()) if (Object.hasOwn(chartCounts, key)) chartCounts[key]++;
  drawChart(chartCounts);
  $("shown").textContent = rows.length + " di " + current.length + " incontri · La classe si applica ad almeno un giocatore";
  const empty = element("tr");
  const cell = element("td", "Nessun incontro corrisponde ai filtri.", "empty");
  cell.colSpan = 6;
  empty.append(cell);
  $("players").replaceChildren(...(rows.length ? rows.map(rowFor) : [empty]));
}

function populate(id, values, format = String) {
  const select = $(id);
  const first = select.options[0];
  const options = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "it"));
  select.replaceChildren(first, ...options.map(value => {
    const option = element("option", format(value));
    option.value = value;
    return option;
  }));
  select.value = "";
}

export function showReport(report, title) {
  current = report.fixtures.map(match => {
    const athletes = match.players.map(id => report.results[id] ?? {});
    return { ...match, athletes, name: athletes.map(row => row.player?.name ?? "Giocatore").join(" vs "),
      classification: athletes.map(row => row.classification ?? "—").join(" / ") };
  });
  $("context").textContent = [title, dateText(report.schedule_date), report.as_of && "Ranking al " + dateText(report.as_of)].filter(Boolean).join(" · ");
  for (const key of ["category", "tournament", "surface"]) populate(key, current.map(row => row[key]), key === "surface" ? surfaceText : String);
  populate("match-date", current.map(row => row.date), dateText);
  populate("filter", Object.keys(classes), key => key + " · " + classes[key]);
  $("search").value = "";
  $("filters").hidden = false;
  render();
}

export function initializeShell() {
  let selected = "dark";
  try { selected = localStorage.getItem("tennis-color") === "light" ? "light" : "dark"; } catch {}
  const theme = $("theme");
  function applyTheme() {
    document.documentElement.dataset.theme = selected;
    theme.setAttribute("aria-pressed", selected === "light");
    theme.textContent = selected === "light" ? "◐ Tema scuro" : "☼ Tema chiaro";
  }
  applyTheme();
  theme.onclick = () => {
    selected = selected === "light" ? "dark" : "light";
    applyTheme();
    try { localStorage.setItem("tennis-color", selected); } catch {}
  };
  if (!$("sidebar")) return;
  const mobile = matchMedia("(max-width: 760px)");
  const syncNavigation = () => $("navigation").setAttribute("aria-expanded",
    mobile.matches ? $("layout").classList.contains("open") : !$("layout").classList.contains("compact"));
  syncNavigation();
  mobile.addEventListener("change", syncNavigation);
  $("navigation").onclick = () => {
    $("layout").classList.toggle(mobile.matches ? "open" : "compact");
    syncNavigation();
  };
  $("sidebar").addEventListener("click", event => {
    if (mobile.matches && event.target.closest("a")) {
      $("layout").classList.remove("open");
      syncNavigation();
    }
  });
  filters.forEach(id => $(id).addEventListener(id === "search" ? "input" : "change", render));
  $("reset").onclick = () => { filters.forEach(id => { $(id).value = ""; }); render(); };
  for (const button of document.querySelectorAll("[data-sort]")) {
    button.onclick = () => {
      const key = button.dataset.sort;
      sort = [key, sort[0] === key ? -sort[1] : 1];
      document.querySelectorAll("th[aria-sort]").forEach(node => node.removeAttribute("aria-sort"));
      button.closest("th").setAttribute("aria-sort", sort[1] === 1 ? "ascending" : "descending");
      render();
    };
  }
}
