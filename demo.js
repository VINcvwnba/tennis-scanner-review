import { initializeShell, showReport } from "./dashboard.js";

initializeShell();
const sample = document.getElementById("sample-data");
if (sample) {
  const report = JSON.parse(sample.textContent);
  showReport(report, "Campione storico · Giocatori anonimizzati");
}
