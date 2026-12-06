const $ = id => document.getElementById(id);
const classes = { ATP: "Pre-filtro ATP", A: "Zero set vinti", B: "Nessun avversario ATP", C: "Dati insufficienti", D: "Set vinto contro ATP" };
const surfaces = { hard: "Cemento", clay: "Terra battuta", grass: "Erba", carpet: "Moquette", indoor: "indoor", outdoor: "outdoor" };
const reasons = { current_atp_points: "Punti ATP presenti", career_coverage_insufficient: "Copertura storica insufficiente", current_atp_unknown: "Ranking corrente indeterminato" };
const filters = ["search", "tournament", "surface", "match-date", "draw"];
const matchFilters = ["category", "tournament", "surface", "date", "draw"];
const matchCollator = new Intl.Collator("it", { numeric: true });
const quick = { category: "", classification: "" };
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
    if (!matchFilters.every(key => !values[key] || row[key] === values[key])) return false;
    if (values.classification && !row.athletes.some(player => player.classification === values.classification)) return false;
    if (!query.length) return true;
    const haystack = normalize([row.name, row.tournament, row.category, row.id, row.round, dateText(row.date)].join(" "));
    return query.every(word => haystack.includes(word));
  }).sort((a, b) => order[1] * matchCollator.compare(String(a[order[0]] ?? ""), String(b[order[0]] ?? "")));
}

function drawChart(counts) {
  const max = Math.max(1, ...Object.values(counts));
  $("chart").replaceChildren(...Object.entries(classes).map(([key, label]) => {
    const button = element("button", null, "bar-row");
    button.type = "button";
    button.setAttribute("aria-label", label + ": " + counts[key] + " giocatori. Mostra incontri");
    button.title = "Filtra: " + label;
    const track = element("span", null, "track");
    const fill = element("span", null, "fill badge-" + key);
    fill.style.setProperty("--size", (counts[key] / max * 100) + "%");
    track.append(fill);
    const caption = element("span", label, "bar-label");
    caption.prepend(status(key));
    button.append(caption, track, element("strong", counts[key], "number"));
    button.onclick = () => {
      resetFilters();
      quick.classification = key;
      render();
      location.hash = "matches";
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
    const history = athlete.history_evidence?.length ? athlete.history_evidence : (athlete.evidence_d ?? []);
    const disclosure = element("details", null, "evidence");
    if (history.length) disclosure.append(element("summary", "Evidenze storiche (" + history.length + ")"));
    for (const evidence of history) {
      const sets = evidence.completed_sets?.map(pair =>
        (evidence.players_in_score_order?.[0] === athlete.player?.id ? pair : [...pair].reverse()).join("–")).join(", ");
      const entry = element("div", null, "evidence-entry");
      entry.append(element("strong", [dateText(evidence.date), evidence.opponent?.name, sets].filter(Boolean).join(" · ")));
      const historical = evidence.opponent_historical_atp;
      const snapshot = evidence.opponent_current_atp;
      entry.append(element("p", [
        historical?.status === "ranked" && "ATP all’incontro: " + historical.rank + " (" + historical.points + " pt)",
        snapshot?.status === "ranked" && "ATP alla scansione: " + snapshot.rank + " (" + snapshot.points + " pt)",
        evidence.sets_won_observed != null && "Set vinti osservati: " + evidence.sets_won_observed,
      ].filter(Boolean).join(" · "), "muted"));
      entry.append(sourceLinks([...(evidence.sources ?? []), historical?.source, snapshot?.source]));
      disclosure.append(entry);
    }
    if (history.length) card.append(disclosure);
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
  names.append(button, element("small", [match.round, drawText(match.draw)].filter(Boolean).join(" · ")),
    element("small", [dateText(match.date), match.tournament, match.category, surfaceText(match.surface)].filter(Boolean).join(" · "), "mobile-meta"));
  const classification = element("td", null, "classification");
  classification.append(...match.athletes.map(player => status(player.classification)));
  row.append(date, names, element("td", match.tournament ?? "—"), element("td", match.category ?? "—"),
    element("td", surfaceText(match.surface)), classification);
  return row;
}

function resetFilters() {
  filters.forEach(id => { $(id).value = ""; });
  quick.category = "";
  quick.classification = "";
}

function buildChips(id, key, values) {
  $(id).replaceChildren(...values.map(([value, name]) => {
    const button = element("button", name, "chip");
    button.type = "button";
    button.dataset.key = key;
    button.dataset.value = value;
    button.setAttribute("aria-pressed", quick[key] === value);
    if (key === "classification" && value) {
      button.replaceChildren(status(value));
      button.setAttribute("aria-label", name);
      button.title = name;
    }
    button.onclick = () => {
      quick[key] = quick[key] === value ? "" : value;
      render();
    };
    return button;
  }));
}

function drawOverview(report) {
  const counts = Object.fromEntries(Object.keys(classes).map(key => [key, 0]));
  for (const row of Object.values(report.results)) if (Object.hasOwn(counts, row.classification)) counts[row.classification]++;
  metrics(report.matches ?? current.length, report.players ?? Object.keys(report.results).length, counts);
  drawChart(counts);
  const groups = new Map();
  for (const match of current) groups.set(match.draw ?? "", (groups.get(match.draw ?? "") ?? 0) + 1);
  $("draw-chart").replaceChildren(...[...groups].map(([draw, count]) => {
    const bar = element("button", null, "bar-row");
    bar.type = "button";
    const track = element("span", null, "track");
    const fill = element("span", null, "fill draw-fill");
    fill.style.setProperty("--size", count / current.length * 100 + "%");
    track.append(fill);
    bar.append(element("span", drawText(draw)), track, element("strong", count, "number"));
    bar.disabled = !draw;
    bar.onclick = () => {
      resetFilters();
      $("draw").value = draw;
      render();
      location.hash = "matches";
    };
    return bar;
  }));
  const preview = [...current].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")
    || (formatTime(a) ?? "99:99").localeCompare(formatTime(b) ?? "99:99")).slice(0, 3);
  $("preview-list").replaceChildren(...(preview.length ? preview.map(match => {
    const item = element("li");
    const button = element("button", match.name, "match-name");
    button.type = "button";
    button.onclick = () => detail(match);
    const meta = element("div", null, "preview-meta");
    meta.append(element("small", [match.tournament, match.category, drawText(match.draw)].filter(Boolean).join(" · ")),
      ...match.athletes.map(player => status(player.classification)));
    item.append(button, meta);
    return item;
  }) : [element("li", "Nessun incontro nel report.")]));
}

function render() {
  if (!current) return;
  const values = { search: $("search").value, ...quick, tournament: $("tournament").value,
    surface: $("surface").value, date: $("match-date").value, draw: $("draw").value };
  const rows = visibleMatches(current, values, sort);
  for (const chip of document.querySelectorAll(".chip")) {
    chip.setAttribute("aria-pressed", quick[chip.dataset.key] === chip.dataset.value);
  }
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
  for (const key of ["tournament", "surface", "draw"]) populate(key, current.map(row => row[key]),
    key === "surface" ? surfaceText : key === "draw" ? drawText : String);
  populate("match-date", current.map(row => row.date), dateText);
  resetFilters();
  const categories = [...new Set(current.map(row => row.category).filter(Boolean))].sort();
  buildChips("quick-category", "category", [["", "Tutte le categorie"], ...categories.map(key => [key, key])]);
  buildChips("quick-class", "classification", [["", "Tutte le classi"], ...Object.entries(classes)]);
  $("filters").hidden = false;
  $("quick-filters").hidden = false;
  drawOverview(report);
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
  const views = [...document.querySelectorAll("[data-view]")];
  const nav = [...document.querySelectorAll("nav a[href^='#']")];
  function route(focus = false) {
    const requested = location.hash.slice(1);
    const active = views.some(view => view.id === requested) ? requested : "overview";
    for (const view of views) view.hidden = view.id !== active;
    for (const link of nav) {
      if (link.hash === "#" + active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (focus) {
      $(active).querySelector("[tabindex='-1']")?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    $("layout").classList.remove("open");
    syncNavigation();
  }

  const syncNavigation = () => $("navigation").setAttribute("aria-expanded",
    mobile.matches ? $("layout").classList.contains("open") : !$("layout").classList.contains("compact"));
  route();
  window.addEventListener("hashchange", () => route(true));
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
  $("reset").onclick = () => { resetFilters(); render(); };
  function updateSort(key) {
    sort = [key, sort[0] === key ? -sort[1] : 1];
    $("mobile-sort").value = key;
    $("sort-direction").textContent = sort[1] === 1 ? "Crescente" : "Decrescente";
    $("sort-direction").setAttribute("aria-pressed", sort[1] === -1);
    document.querySelectorAll("th[aria-sort]").forEach(node => node.removeAttribute("aria-sort"));
    document.querySelector(`[data-sort="${key}"]`)?.closest("th")
      .setAttribute("aria-sort", sort[1] === 1 ? "ascending" : "descending");
    render();
  }
  $("sort-direction").onclick = () => updateSort(sort[0]);
  $("mobile-sort").onchange = event => updateSort(event.target.value);
  for (const button of document.querySelectorAll("[data-sort]")) {
    button.onclick = () => updateSort(button.dataset.sort);
  }
}
