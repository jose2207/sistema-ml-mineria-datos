import { useState, useEffect } from "react";
import Plot from "react-plotly.js";

// ══════════════════════════════════════════════
// PALETA Y ESTILOS GLOBALES
// ══════════════════════════════════════════════
const C = {
  bg:        "#050b18",
  surface:   "#0a1628",
  card:      "#0f2040",
  border:    "#1a3a6b",
  accent:    "#00d4ff",
  accent2:   "#7c3aed",
  accent3:   "#f59e0b",
  green:     "#10b981",
  red:       "#ef4444",
  pink:      "#ec4899",
  text:      "#e2e8f0",
  muted:     "#64748b",
  highlight: "#1e4080",
};

const GRADIENT = `linear-gradient(135deg, #00d4ff22 0%, #7c3aed22 50%, #050b18 100%)`;

const injectStyles = () => {
  if (document.getElementById("mlpro-styles")) return;
  const s = document.createElement("style");
  s.id = "mlpro-styles";
  s.innerHTML = `
    @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: ${C.bg}; color: ${C.text}; font-family: 'Syne', sans-serif; }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: ${C.surface}; }
    ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: ${C.accent}; }
    a { color: ${C.muted}; text-decoration: none; font-size: 13px; font-weight: 500; transition: color .2s; }
    a:hover { color: ${C.accent}; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; font-family: 'JetBrains Mono', monospace; }
    thead tr { background: ${C.highlight}; }
    th { padding: 10px 14px; text-align: left; color: ${C.accent}; font-weight: 600; font-size: 11px;
         text-transform: uppercase; letter-spacing: .08em; border-bottom: 1px solid ${C.border}; }
    td { padding: 9px 14px; border-bottom: 1px solid ${C.border}20; color: ${C.text}; }
    tbody tr:hover { background: ${C.highlight}30; }
    tbody tr:nth-child(even) { background: ${C.surface}60; }
    input[type="file"] { color: ${C.muted}; font-family: 'JetBrains Mono', monospace; font-size: 13px; cursor: pointer; }
    input[type="file"]::file-selector-button {
      background: ${C.highlight}; color: ${C.accent}; border: 1px solid ${C.border};
      padding: 8px 16px; border-radius: 8px; cursor: pointer; font-family: 'Syne', sans-serif;
      font-weight: 600; font-size: 13px; transition: all .2s; margin-right: 12px;
    }
    input[type="file"]::file-selector-button:hover { background: ${C.accent}; color: ${C.bg}; }
    .pulse { animation: pulse 2s infinite; }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }
    .badge { display:inline-flex; align-items:center; gap:4px; padding:3px 10px; border-radius:20px;
             font-size:11px; font-weight:600; font-family:'JetBrains Mono',monospace; }
    .badge-green { background:${C.green}22; color:${C.green}; border:1px solid ${C.green}44; }
    .badge-red   { background:${C.red}22;   color:${C.red};   border:1px solid ${C.red}44; }
    .badge-blue  { background:${C.accent}22; color:${C.accent}; border:1px solid ${C.accent}44; }
    .badge-purple{ background:${C.accent2}22; color:#a78bfa; border:1px solid ${C.accent2}44; }
    .badge-gold  { background:${C.accent3}22; color:${C.accent3}; border:1px solid ${C.accent3}44; }
    .metric-best { background: linear-gradient(90deg,${C.green}22,transparent); }
    @media(max-width:900px){
      .sidebar-wrap { display:none!important; }
      .main-wrap { margin-left:0!important; width:100%!important; padding:16px!important; }
      .cards-4 { grid-template-columns:repeat(2,1fr)!important; }
      .pipeline-grid { grid-template-columns:repeat(3,1fr)!important; }
      .grid-2 { grid-template-columns:1fr!important; }
    }
  `;
  document.head.appendChild(s);
};

// ══════════════════════════════════════════════
// HELPERS DE GRÁFICOS
// ══════════════════════════════════════════════
const PLOT_COLORS = [C.accent, C.accent2, C.green, C.pink, C.accent3, "#06b6d4", "#8b5cf6", "#14b8a6", "#f97316"];

function plotLayout(title, extra = {}) {
  return {
    title: { text: title, font: { color: C.text, size: 14, family: "Syne" } },
    paper_bgcolor: "transparent",
    plot_bgcolor: C.surface + "80",
    font: { color: C.muted, family: "JetBrains Mono", size: 11 },
    margin: { t: 50, l: 55, r: 20, b: 60 },
    autosize: true,
    xaxis: { gridcolor: C.border + "50", zerolinecolor: C.border },
    yaxis: { gridcolor: C.border + "50", zerolinecolor: C.border },
    legend: { bgcolor: "transparent", font: { color: C.muted, size: 11 } },
    ...extra,
  };
}

function fmt(v, d = 4) {
  if (v === null || v === undefined) return "—";
  if (typeof v === "number") return v.toFixed(d);
  return String(v);
}

function metricaBadge(val) {
  if (val === null || val === undefined) return <span className="badge badge-red">—</span>;
  const n = typeof val === "number" ? val : parseFloat(val);
  if (isNaN(n)) return <span className="badge badge-red">—</span>;
  const cls = n >= 0.85 ? "badge-green" : n >= 0.7 ? "badge-blue" : n >= 0.5 ? "badge-gold" : "badge-red";
  return <span className={`badge ${cls}`}>{n.toFixed(4)}</span>;
}

// ══════════════════════════════════════════════
// COMPONENTES BASE
// ══════════════════════════════════════════════
function Panel({ title, icon, children, accent = C.accent }) {
  return (
    <section style={{
      background: C.surface,
      border: `1px solid ${C.border}`,
      borderRadius: 20,
      padding: 28,
      marginBottom: 24,
      position: "relative",
      overflow: "hidden",
    }}>
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 3,
        background: `linear-gradient(90deg, ${accent}, ${accent}44, transparent)`
      }} />
      {title && (
        <h2 style={{ fontSize: 17, fontWeight: 700, color: C.text, marginBottom: 18, display: "flex", alignItems: "center", gap: 10 }}>
          {icon && <span style={{ fontSize: 20 }}>{icon}</span>}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

function PlotBox({ title, children, half = false }) {
  return (
    <div style={{
      background: C.card,
      border: `1px solid ${C.border}`,
      borderRadius: 16,
      padding: 20,
      marginBottom: 16,
    }}>
      {title && <h3 style={{ fontSize: 13, color: C.muted, marginBottom: 12, fontFamily: "JetBrains Mono", textTransform: "uppercase", letterSpacing: ".06em" }}>{title}</h3>}
      {children}
    </div>
  );
}

function Grid2({ children }) {
  return (
    <div className="grid-2" style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 16 }}>
      {children}
    </div>
  );
}

function StatCard({ label, value, icon, color = C.accent, sub }) {
  return (
    <div style={{
      background: C.card,
      border: `1px solid ${C.border}`,
      borderRadius: 16,
      padding: "20px 22px",
      borderLeft: `3px solid ${color}`,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <p style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: ".1em", marginBottom: 6 }}>{label}</p>
          <h3 style={{ fontSize: 32, fontWeight: 800, color, lineHeight: 1 }}>{value}</h3>
          {sub && <p style={{ fontSize: 11, color: C.muted, marginTop: 6 }}>{sub}</p>}
        </div>
        {icon && <span style={{ fontSize: 28, opacity: .6 }}>{icon}</span>}
      </div>
    </div>
  );
}

function TablaCont({ headers, children }) {
  return (
    <div style={{ overflowX: "auto", borderRadius: 12, border: `1px solid ${C.border}` }}>
      <table>
        <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Txt({ children, muted, small, bold }) {
  return (
    <p style={{
      color: muted ? C.muted : C.text,
      fontSize: small ? 13 : 15,
      fontWeight: bold ? 700 : 400,
      lineHeight: 1.65,
      marginBottom: 8,
    }}>
      {children}
    </p>
  );
}

function InfoBox({ children, color = C.accent }) {
  return (
    <div style={{
      background: color + "12",
      border: `1px solid ${color}33`,
      borderRadius: 12,
      padding: "14px 18px",
      margin: "14px 0",
    }}>
      {children}
    </div>
  );
}

// ══════════════════════════════════════════════
// TABLA DE MODELOS — con ranking y mejor modelo resaltado
// ══════════════════════════════════════════════
function TablaModelos({ data = [], mejor }) {
  if (!data || data.length === 0) return <Txt muted>No hay modelos para mostrar.</Txt>;

  const cols = ["Modelo", "Accuracy", "Precision", "Recall", "F1-Score", "ROC AUC", "PR AUC", "Estado"];

  return (
    <div style={{ overflowX: "auto", borderRadius: 12, border: `1px solid ${C.border}` }}>
      <table>
        <thead><tr>{cols.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {data.map((m, i) => {
            const isBest = m.modelo === mejor;
            return (
              <tr key={i} className={isBest ? "metric-best" : ""}>
                <td style={{ fontWeight: isBest ? 700 : 400, color: isBest ? C.green : C.text }}>
                  {isBest && <span style={{ marginRight: 6 }}>🏆</span>}
                  {m.modelo}
                  {i === 0 && !isBest && <span className="badge badge-blue" style={{ marginLeft: 8 }}>Top</span>}
                </td>
                <td>{metricaBadge(m.accuracy)}</td>
                <td>{metricaBadge(m.precision)}</td>
                <td>{metricaBadge(m.recall)}</td>
                <td>{metricaBadge(m.f1_score)}</td>
                <td>{metricaBadge(m.roc_auc)}</td>
                <td>{metricaBadge(m.pr_auc)}</td>
                <td>
                  {m.error
                    ? <span className="badge badge-red">Error</span>
                    : <span className="badge badge-green">OK</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ══════════════════════════════════════════════
// GRÁFICO RADAR DE MÉTRICAS DEL MEJOR MODELO
// ══════════════════════════════════════════════
function RadarMejorModelo({ modelos = [], mejor }) {
  const m = modelos.find(x => x.modelo === mejor);
  if (!m) return null;

  const cats = ["Accuracy", "Precision", "Recall", "F1-Score", "ROC AUC"];
  const vals = [m.accuracy, m.precision, m.recall, m.f1_score, m.roc_auc].map(v => v ?? 0);

  return (
    <PlotBox title={`Perfil del mejor modelo: ${mejor}`}>
      <Plot
        data={[{
          type: "scatterpolar",
          r: [...vals, vals[0]],
          theta: [...cats, cats[0]],
          fill: "toself",
          fillcolor: C.green + "33",
          line: { color: C.green, width: 2 },
          marker: { color: C.green, size: 7 },
          name: mejor,
        }]}
        layout={{
          ...plotLayout(""),
          polar: {
            radialaxis: { visible: true, range: [0, 1], gridcolor: C.border + "60", color: C.muted },
            angularaxis: { gridcolor: C.border + "60", color: C.muted },
            bgcolor: "transparent",
          },
          showlegend: false,
        }}
        config={{ responsive: true, displayModeBar: false }}
        style={{ width: "100%", height: 320 }}
      />
    </PlotBox>
  );
}

// ══════════════════════════════════════════════
// COMPARATIVA BARRAS MODELOS
// ══════════════════════════════════════════════
function GraficoComparativa({ modelos = [] }) {
  if (!modelos.length) return null;
  const nombres = modelos.map(m => m.modelo);
  const metricas = [
    { key: "accuracy",  label: "Accuracy",  color: C.accent },
    { key: "precision", label: "Precision", color: C.accent2 },
    { key: "recall",    label: "Recall",    color: C.green },
    { key: "f1_score",  label: "F1-Score",  color: C.accent3 },
    { key: "roc_auc",   label: "ROC AUC",   color: C.pink },
    { key: "pr_auc",    label: "PR AUC",    color: "#06b6d4" },
  ];
  return (
    <PlotBox title="Comparativa completa de métricas por modelo">
      <Plot
        data={metricas.map(({ key, label, color }) => ({
          x: nombres,
          y: modelos.map(m => m[key] ?? 0),
          type: "bar",
          name: label,
          marker: { color, opacity: .85 },
        }))}
        layout={{ ...plotLayout(""), barmode: "group", height: 400 }}
        config={{ responsive: true, displayModeBar: false }}
        style={{ width: "100%" }}
      />
    </PlotBox>
  );
}

// ══════════════════════════════════════════════
// SECCIÓN OHE INFO
// ══════════════════════════════════════════════
function OHEInfo({ ohe_info }) {
  if (!ohe_info) return null;
  return (
    <InfoBox color={C.accent2}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 20 }}>🔢</span>
        <strong style={{ color: "#a78bfa", fontSize: 14 }}>One-Hot Encoding aplicado</strong>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 12 }}>
        <div>
          <p style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>COLUMNAS NUMÉRICAS (sin cambio)</p>
          {ohe_info.columnas_numericas?.map(c => (
            <span key={c} className="badge badge-blue" style={{ margin: "2px" }}>{c}</span>
          ))}
          {(!ohe_info.columnas_numericas || ohe_info.columnas_numericas.length === 0) &&
            <span style={{ color: C.muted, fontSize: 12 }}>Ninguna</span>}
        </div>
        <div>
          <p style={{ fontSize: 11, color: C.muted, marginBottom: 4 }}>COLUMNAS CATEGÓRICAS → OHE</p>
          {ohe_info.columnas_categoricas?.map(c => (
            <span key={c} className="badge badge-purple" style={{ margin: "2px" }}>{c}</span>
          ))}
          {(!ohe_info.columnas_categoricas || ohe_info.columnas_categoricas.length === 0) &&
            <span style={{ color: C.muted, fontSize: 12 }}>Ninguna</span>}
        </div>
      </div>
      <p style={{ fontSize: 12, color: C.muted, marginTop: 10 }}>
        Total columnas entrada: <strong style={{ color: C.text }}>{ohe_info.total_columnas_entrada}</strong>
      </p>
    </InfoBox>
  );
}

// ══════════════════════════════════════════════
// COMPONENTES DE TABLAS
// ══════════════════════════════════════════════
function TablaPreview({ analisis }) {
  if (!analisis?.vista_previa || !analisis?.columnas_dataset) return <Txt muted>Sin vista previa.</Txt>;
  return (
    <div style={{ overflowX: "auto", borderRadius: 12, border: `1px solid ${C.border}` }}>
      <table>
        <thead><tr>{analisis.columnas_dataset.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {analisis.vista_previa.map((row, i) => (
            <tr key={i}>
              {analisis.columnas_dataset.map(col => (
                <td key={col}>{String(row[col] ?? "")}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablaNumerica({ data = {} }) {
  const entries = Object.entries(data || {});
  if (!entries.length) return <Txt muted>Sin variables numéricas.</Txt>;
  return (
    <TablaCont headers={["Variable", "Media", "Mediana", "Mín", "Máx", "Desv.", "Asimetría"]}>
      {entries.map(([k, v]) => (
        <tr key={k}>
          <td style={{ color: C.accent }}>{k}</td>
          <td>{fmt(v.media, 3)}</td><td>{fmt(v.mediana, 3)}</td>
          <td>{fmt(v.minimo, 3)}</td><td>{fmt(v.maximo, 3)}</td>
          <td>{fmt(v.desviacion, 3)}</td><td>{fmt(v.asimetria, 3)}</td>
        </tr>
      ))}
    </TablaCont>
  );
}

function TablaOutliers({ data = {} }) {
  const entries = Object.entries(data || {});
  if (!entries.length) return <Txt muted>No se detectaron outliers.</Txt>;
  return (
    <TablaCont headers={["Variable", "Cantidad", "%", "Límite inf.", "Límite sup."]}>
      {entries.map(([k, v]) => (
        <tr key={k}>
          <td style={{ color: C.accent3 }}>{k}</td>
          <td><span className="badge badge-red">{v.cantidad}</span></td>
          <td>{v.porcentaje}%</td>
          <td>{fmt(v.limite_inferior, 3)}</td><td>{fmt(v.limite_superior, 3)}</td>
        </tr>
      ))}
    </TablaCont>
  );
}

function TablaKMeans({ data = [] }) {
  if (!data?.length) return <Txt muted>Sin resultados K-Means.</Txt>;
  return (
    <TablaCont headers={["K clusters", "Silhouette Score"]}>
      {data.map((x, i) => (
        <tr key={i}>
          <td>k = {x.k}</td>
          <td>{metricaBadge(x.silhouette)}</td>
        </tr>
      ))}
    </TablaCont>
  );
}

function TablaPerfiles({ data = [] }) {
  if (!data?.length) return <Txt muted>Sin perfiles de clústeres.</Txt>;
  return (
    <TablaCont headers={["Cluster", "Registros", "%", "Promedios principales"]}>
      {data.map((p, i) => (
        <tr key={i}>
          <td><span className="badge badge-blue">#{p.cluster}</span></td>
          <td>{p.cantidad}</td>
          <td>{p.porcentaje}%</td>
          <td style={{ fontSize: 12, color: C.muted }}>
            {Object.entries(p.promedios || {}).slice(0, 5).map(([a, b]) => `${a}: ${b}`).join(" · ")}
          </td>
        </tr>
      ))}
    </TablaCont>
  );
}

// ══════════════════════════════════════════════
// SIDEBAR
// ══════════════════════════════════════════════
const NAV = [
  ["#inicio",         "🏠", "Inicio"],
  ["#carga",          "📂", "Cargar CSV"],
  ["#preview",        "👁", "Vista previa"],
  ["#eda",            "📊", "EDA"],
  ["#limpieza",       "🧹", "Limpieza"],
  ["#clustering",     "🔵", "Clustering"],
  ["#clasificacion",  "🤖", "Clasificación"],
  ["#evaluacion",     "📈", "Curvas ROC"],
  ["#matriz",         "🔲", "Matriz confusión"],
  ["#interpretacion", "💡", "Interpretación"],
];

function Sidebar({ hasData }) {
  return (
    <aside className="sidebar-wrap" style={{
      width: 240,
      background: C.surface,
      borderRight: `1px solid ${C.border}`,
      position: "fixed",
      top: 0, left: 0, bottom: 0,
      padding: "28px 0",
      display: "flex",
      flexDirection: "column",
      zIndex: 100,
    }}>
      <div style={{ padding: "0 24px 28px" }}>
        <div style={{
          fontSize: 22, fontWeight: 800, color: C.accent,
          letterSpacing: "-0.02em", lineHeight: 1.1,
        }}>
          ML<span style={{ color: C.accent2 }}>Pro</span>
        </div>
        <p style={{ fontSize: 11, color: C.muted, marginTop: 4, fontFamily: "JetBrains Mono" }}>
          Pipeline · v2.0
        </p>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "0 12px" }}>
        {NAV.map(([href, icon, label]) => (
          <a key={href} href={href} style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "9px 12px", borderRadius: 10, marginBottom: 2,
            fontSize: 13, fontWeight: 500,
            color: hasData ? C.text : C.muted,
            transition: "all .15s",
          }}
            onMouseEnter={e => { e.currentTarget.style.background = C.highlight; e.currentTarget.style.color = C.accent; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = hasData ? C.text : C.muted; }}
          >
            <span style={{ fontSize: 16, width: 20, textAlign: "center" }}>{icon}</span>
            {label}
          </a>
        ))}
      </div>
      <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.border}` }}>
        <p style={{ fontSize: 11, color: C.muted, fontFamily: "JetBrains Mono" }}>
          Minería de Datos · Unidad 2
        </p>
      </div>
    </aside>
  );
}

// ══════════════════════════════════════════════
// APP PRINCIPAL
// ══════════════════════════════════════════════
export default function App() {
  const [file, setFile] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);

  useEffect(() => { injectStyles(); }, []);

  useEffect(() => {
    if (!loading) { setProgress(0); return; }
    let p = 0;
    const iv = setInterval(() => {
      p += Math.random() * 8;
      if (p > 92) p = 92;
      setProgress(p);
    }, 300);
    return () => clearInterval(iv);
  }, [loading]);

  const subirCSV = async () => {
    if (!file) { setError("Selecciona un archivo CSV primero."); return; }
    setLoading(true); setError(""); setResultado(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("http://localhost:5000/api/upload", { method: "POST", body: fd });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch {
        setError("El backend no devolvió JSON válido. Revisa la consola de Flask."); setLoading(false); return;
      }
      if (!res.ok) {
        setError(`${data.error || "Error al procesar."} ${data.detalle ? "→ " + data.detalle : ""}`);
      } else {
        setResultado(data);
        setProgress(100);
      }
    } catch {
      setError("No se pudo conectar con Flask en http://localhost:5000. ¿Está corriendo?");
    }
    setLoading(false);
  };

  const a = resultado?.analisis;
  const eda = a?.eda;
  const limpieza = a?.limpieza;
  const ml = a?.ml;
  const cl = a?.clustering;

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: C.bg }}>
      <Sidebar hasData={!!a} />

      <main className="main-wrap" style={{ marginLeft: 240, flex: 1, padding: "32px 36px", maxWidth: "100%" }}>

        {/* ── HERO ── */}
        <section id="inicio" style={{
          background: GRADIENT,
          border: `1px solid ${C.border}`,
          borderRadius: 24,
          padding: "40px 44px",
          marginBottom: 28,
          position: "relative",
          overflow: "hidden",
        }}>
          <div style={{
            position: "absolute", top: -60, right: -60,
            width: 300, height: 300,
            background: `radial-gradient(circle, ${C.accent2}22, transparent 70%)`,
            pointerEvents: "none",
          }} />
          <span style={{
            display: "inline-block",
            background: C.accent + "22",
            color: C.accent,
            border: `1px solid ${C.accent}44`,
            borderRadius: 20,
            padding: "4px 14px",
            fontSize: 12,
            fontWeight: 600,
            marginBottom: 14,
            fontFamily: "JetBrains Mono",
          }}>
            ◆ Minería de Datos
          </span>
          <h1 style={{ fontSize: 38, fontWeight: 800, color: C.text, lineHeight: 1.15, marginBottom: 14 }}>
            Minería de<br />
            <span style={{ color: C.accent }}>Datos</span>
          </h1>
          <p style={{ color: C.muted, fontSize: 15, lineHeight: 1.7, maxWidth: 700 }}>
            EDA automático · One-Hot Encoding · K-Means + Clustering Jerárquico ·
            9 modelos comparados · Regresión Logística · XGBoost · LightGBM ·
            Naive Bayes · Árbol · KNN · Random Forest · SVM · Red Neuronal ·
            ROC AUC · PR AUC · Matriz de confusión
          </p>
        </section>

        {/* ── PIPELINE STEPS ── */}
        <div className="pipeline-grid" style={{
          display: "grid",
          gridTemplateColumns: "repeat(5,1fr)",
          gap: 12,
          marginBottom: 28,
        }}>
          {[
            ["📂","Carga CSV"],["🔍","EDA"],["🧹","Limpieza"],
            ["🔢","OHE"],["🔵","K-Means"],["📊","Jerárquico"],
            ["🤖","Modelos"],["📈","Métricas"],["🔲","Matriz"],["💡","Resultado"],
          ].map(([ico, lbl], i) => (
            <div key={lbl} style={{
              background: C.card,
              border: `1px solid ${C.border}`,
              borderRadius: 14,
              padding: "14px 12px",
              textAlign: "center",
            }}>
              <div style={{ fontSize: 22, marginBottom: 4 }}>{ico}</div>
              <div style={{ fontSize: 10, color: C.muted, fontFamily: "JetBrains Mono", textTransform: "uppercase" }}>
                {String(i + 1).padStart(2, "0")}
              </div>
              <div style={{ fontSize: 12, color: C.text, fontWeight: 600, marginTop: 2 }}>{lbl}</div>
            </div>
          ))}
        </div>

        {/* ── CARGA ── */}
        <section id="carga">
          <Panel title="Cargar archivo CSV" icon="📂" accent={C.accent}>
            <Txt muted small>
              Acepta separadores: coma, punto y coma, tabulación, pipe. Encodings: UTF-8, Latin-1, CP1252.
              Detecta columnas numéricas y categóricas automáticamente. Aplica OHE a todas las categóricas.
            </Txt>
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 18, flexWrap: "wrap" }}>
              <input type="file" accept=".csv" onChange={e => setFile(e.target.files[0])} />
              <button
                onClick={subirCSV}
                disabled={loading}
                style={{
                  background: loading ? C.muted : `linear-gradient(135deg, ${C.accent}, ${C.accent2})`,
                  color: C.bg,
                  padding: "12px 28px",
                  border: "none",
                  borderRadius: 12,
                  cursor: loading ? "not-allowed" : "pointer",
                  fontWeight: 700,
                  fontSize: 14,
                  fontFamily: "Syne, sans-serif",
                  transition: "all .2s",
                  boxShadow: loading ? "none" : `0 0 20px ${C.accent}44`,
                }}
              >
                {loading ? "⏳ Procesando…" : "⚡ Analizar CSV"}
              </button>
            </div>

            {loading && (
              <div style={{ marginTop: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ fontSize: 12, color: C.muted }}>Procesando pipeline completo…</span>
                  <span style={{ fontSize: 12, color: C.accent, fontFamily: "JetBrains Mono" }}>{Math.round(progress)}%</span>
                </div>
                <div style={{ background: C.card, borderRadius: 8, height: 8, overflow: "hidden" }}>
                  <div style={{
                    height: "100%",
                    width: `${progress}%`,
                    background: `linear-gradient(90deg, ${C.accent}, ${C.accent2})`,
                    transition: "width .3s ease",
                    borderRadius: 8,
                  }} />
                </div>
                {["Leyendo CSV y detectando encoding…","Ejecutando EDA y estadísticas…","Aplicando One-Hot Encoding…","Entrenando todos los modelos…"].map((msg, i) => (
                  <div key={i} className="pulse" style={{
                    fontSize: 12, color: C.muted,
                    marginTop: 6, fontFamily: "JetBrains Mono",
                    opacity: progress > i * 25 ? 1 : .3,
                  }}>
                    {progress > (i + 1) * 25 ? "✅" : "⏳"} {msg}
                  </div>
                ))}
              </div>
            )}

            {file && !loading && <p style={{ color: C.green, fontSize: 13, marginTop: 12, fontFamily: "JetBrains Mono" }}>✓ {file.name}</p>}
            {error && (
              <div style={{
                background: C.red + "18",
                border: `1px solid ${C.red}44`,
                borderRadius: 12,
                padding: "14px 18px",
                marginTop: 16,
                color: C.red,
                fontSize: 14,
              }}>
                ⚠️ {error}
              </div>
            )}
          </Panel>
        </section>

        {a && (
          <>
            {/* ── STATS CARDS ── */}
            <div className="cards-4" style={{
              display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16, marginBottom: 24,
            }}>
              <StatCard label="Filas"         value={a.filas}     icon="📋" color={C.accent} />
              <StatCard label="Columnas"      value={a.columnas}  icon="📊" color={C.accent2} />
              <StatCard label="Numéricas"     value={a.variables_numericas?.length || 0}  icon="🔢" color={C.green} sub="Sin cambio" />
              <StatCard label="Categóricas"   value={a.variables_categoricas?.length || 0} icon="🏷" color={C.accent3} sub="→ OHE aplicado" />
            </div>

            {/* ── COLUMNAS POR TIPO ── */}
            <Panel title="Detección de columnas y codificación" icon="🔍" accent={C.accent3}>
              <Grid2>
                <div>
                  <p style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 10 }}>
                    ✅ Columnas Numéricas (mantienen sus valores)
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {a.variables_numericas?.map(c => (
                      <span key={c} className="badge badge-blue">{c}</span>
                    ))}
                    {!a.variables_numericas?.length && <span style={{ color: C.muted, fontSize: 12 }}>Ninguna</span>}
                  </div>
                </div>
                <div>
                  <p style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 10 }}>
                    🔢 Columnas Categóricas → One-Hot Encoding
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {a.variables_categoricas?.map(c => (
                      <span key={c} className="badge badge-purple">{c}</span>
                    ))}
                    {!a.variables_categoricas?.length && <span style={{ color: C.muted, fontSize: 12 }}>Ninguna</span>}
                  </div>
                </div>
              </Grid2>
              <InfoBox color={C.accent}>
                <Txt small>
                  ⚡ <strong>One-Hot Encoding</strong>: Todas las columnas categóricas se transforman automáticamente
                  en columnas numéricas binarias (0/1) para que <strong>todos los modelos puedan usar todas las columnas</strong>.
                  La transformación se aplica dentro del Pipeline para evitar data leakage.
                </Txt>
              </InfoBox>
            </Panel>

            {/* ── VISTA PREVIA ── */}
            <section id="preview">
              <Panel title="Vista previa del dataset" icon="👁" accent={C.accent}>
                <TablaPreview analisis={a} />
              </Panel>
            </section>

            <Panel title="Diagnóstico inicial" icon="📋" accent={C.muted}>
              {a.interpretaciones?.map((x, i) => <Txt key={i} small>{x}</Txt>)}
              <InfoBox color={C.accent2}>
                <Txt small bold>Recomendación: </Txt>
                <Txt small muted>{a.interpretacion_recomendacion}</Txt>
              </InfoBox>
            </Panel>

            {/* ── EDA ── */}
            {eda && (
              <section id="eda">
                <Panel title="EDA — Análisis exploratorio" icon="📊" accent={C.accent}>
                  {eda.error && <InfoBox color={C.red}><Txt small>{eda.error}</Txt></InfoBox>}

                  {Object.keys(eda.histogramas || {}).length > 0 && (
                    <>
                      <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 14 }}>
                        Distribución de variables numéricas
                      </h3>
                      <Grid2>
                        {Object.entries(eda.histogramas || {}).map(([col, h], idx) => (
                          <PlotBox key={col} title={`Distribución: ${col}`}>
                            <Plot
                              data={[{
                                x: h.bins?.slice(0, -1) || [],
                                y: h.counts || [],
                                type: "bar",
                                marker: {
                                  color: PLOT_COLORS[idx % PLOT_COLORS.length],
                                  opacity: .85,
                                },
                              }]}
                              layout={{ ...plotLayout(""), height: 230 }}
                              config={{ responsive: true, displayModeBar: false }}
                              style={{ width: "100%" }}
                            />
                          </PlotBox>
                        ))}
                      </Grid2>
                    </>
                  )}

                  {Object.keys(eda.barras || {}).length > 0 && (
                    <>
                      <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "20px 0 14px" }}>
                        Frecuencias de variables categóricas
                      </h3>
                      <Grid2>
                        {Object.entries(eda.barras || {}).map(([col, b], idx) => (
                          <PlotBox key={col} title={`Categorías: ${col}`}>
                            <Plot
                              data={[{
                                x: b.labels || [],
                                y: b.values || [],
                                type: "bar",
                                marker: { color: PLOT_COLORS[(idx + 3) % PLOT_COLORS.length], opacity: .85 },
                              }]}
                              layout={{ ...plotLayout(""), height: 230 }}
                              config={{ responsive: true, displayModeBar: false }}
                              style={{ width: "100%" }}
                            />
                          </PlotBox>
                        ))}
                      </Grid2>
                    </>
                  )}

                  <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "20px 0 14px" }}>
                    Interpretación automática del EDA
                  </h3>
                  <InfoBox color={C.green}>
                    {eda.interpretaciones_eda?.map((x, i) => <Txt key={i} small>• {x}</Txt>)}
                  </InfoBox>

                  <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "20px 0 14px" }}>
                    Resumen estadístico
                  </h3>
                  <TablaNumerica data={eda.resumen_numerico} />

                  <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "20px 0 14px" }}>
                    Outliers detectados (método IQR)
                  </h3>
                  <TablaOutliers data={eda.outliers} />

                  {Object.keys(eda.outliers || {}).length > 0 && (
                    <PlotBox title="Cantidad de outliers por variable">
                      <Plot
                        data={[{
                          x: Object.keys(eda.outliers || {}),
                          y: Object.values(eda.outliers || {}).map(v => v.cantidad || 0),
                          type: "bar",
                          marker: {
                            color: Object.values(eda.outliers || {}).map(v =>
                              v.porcentaje > 10 ? C.red : v.porcentaje > 5 ? C.accent3 : C.green
                            ),
                            opacity: .85,
                          },
                        }]}
                        layout={{ ...plotLayout(""), height: 280 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                  )}

                  {Object.keys(eda.correlacion || {}).length > 0 && (
                    <PlotBox title="Mapa de calor — Correlaciones">
                      <Plot
                        data={[{
                          z: Object.values(eda.correlacion || {}).map(row => Object.values(row)),
                          x: Object.keys(eda.correlacion || {}),
                          y: Object.keys(eda.correlacion || {}),
                          type: "heatmap",
                          colorscale: [[0,"#7c3aed"],[0.5,"#0a1628"],[1,"#00d4ff"]],
                          zmid: 0,
                          showscale: true,
                        }]}
                        layout={{ ...plotLayout(""), height: 380 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                  )}
                </Panel>
              </section>
            )}

            {/* ── LIMPIEZA ── */}
            {limpieza && (
              <section id="limpieza">
                <Panel title="Limpieza automática de datos" icon="🧹" accent={C.accent3}>
                  {limpieza.interpretacion?.map((x, i) => <Txt key={i} small>• {x}</Txt>)}
                  <Grid2>
                    <PlotBox title="Valores nulos por columna">
                      <Plot
                        data={[{
                          x: Object.keys(a.nulos || {}),
                          y: Object.values(a.nulos || {}),
                          type: "bar",
                          marker: { color: C.red, opacity: .8 },
                        }]}
                        layout={{ ...plotLayout(""), height: 250 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                    <PlotBox title="Resumen de calidad de datos">
                      <Plot
                        data={[{
                          labels: ["Nulos", "Duplicados", "Datos válidos"],
                          values: [
                            limpieza.nulos_total || 0,
                            limpieza.duplicados || 0,
                            Math.max(0, (a.filas * a.columnas) - (limpieza.nulos_total || 0) - (limpieza.duplicados || 0))
                          ],
                          type: "pie",
                          hole: 0.5,
                          marker: { colors: [C.red, C.accent3, C.green] },
                        }]}
                        layout={{ ...plotLayout(""), height: 250 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                  </Grid2>
                </Panel>
              </section>
            )}

            {/* ── CLUSTERING ── */}
            {cl && (
              <section id="clustering">
                <Panel title="Clustering — K-Means + Jerárquico" icon="🔵" accent={C.accent2}>
                  {cl.error && <InfoBox color={C.red}><Txt small>{cl.error}</Txt></InfoBox>}
                  {cl.interpretacion?.map((x, i) => <Txt key={i} small>{x}</Txt>)}

                  <Grid2>
                    <div>
                      <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "16px 0 10px" }}>
                        Evaluación K-Means (silhouette)
                      </h3>
                      <TablaKMeans data={cl.kmeans} />
                    </div>
                    <div>
                      {cl.jerarquico && (
                        <InfoBox color={C.accent2}>
                          <Txt small bold>Clustering Jerárquico</Txt>
                          <Txt small muted>Clusters: {cl.jerarquico.clusters} · Silhouette: {cl.jerarquico.silhouette}</Txt>
                        </InfoBox>
                      )}
                    </div>
                  </Grid2>

                  {cl.kmeans?.length > 0 && (
                    <PlotBox title="Índice Silhouette por número de clusters K">
                      <Plot
                        data={[{
                          x: cl.kmeans.map(k => k.k),
                          y: cl.kmeans.map(k => k.silhouette),
                          type: "scatter",
                          mode: "lines+markers",
                          marker: { color: C.accent2, size: 10, symbol: "circle" },
                          line: { color: C.accent2, width: 3 },
                          fill: "tozeroy",
                          fillcolor: C.accent2 + "15",
                        }]}
                        layout={{ ...plotLayout(""), height: 280 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                  )}

                  {cl.scatter && (
                    <PlotBox title={`Visualización de clusters: ${cl.scatter.x_col} vs ${cl.scatter.y_col}`}>
                      <Plot
                        data={[{
                          x: cl.scatter.x || [],
                          y: cl.scatter.y || [],
                          mode: "markers",
                          type: "scatter",
                          marker: {
                            color: cl.scatter.cluster || [],
                            colorscale: "Portland",
                            size: 7,
                            showscale: true,
                            opacity: .8,
                          },
                        }]}
                        layout={{ ...plotLayout(""), height: 360 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                  )}

                  {cl.dendrograma && (
                    <PlotBox title="Dendrograma — Clustering Jerárquico">
                      <Plot
                        data={(cl.dendrograma.icoord || []).map((x, i) => ({
                          x,
                          y: cl.dendrograma.dcoord?.[i] || [],
                          type: "scatter",
                          mode: "lines",
                          line: { color: PLOT_COLORS[i % PLOT_COLORS.length], width: 1.5 },
                          showlegend: false,
                        }))}
                        layout={{ ...plotLayout(""), height: 300 }}
                        config={{ responsive: true, displayModeBar: false }}
                        style={{ width: "100%" }}
                      />
                    </PlotBox>
                  )}

                  <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "20px 0 10px" }}>
                    Perfiles de grupos detectados
                  </h3>
                  <TablaPerfiles data={cl.perfiles} />
                </Panel>
              </section>
            )}

            {/* ── CLASIFICACIÓN ── */}
            {ml?.tipo === "clasificacion" && (
              <>
                <section id="clasificacion">
                  <Panel title="Clasificación supervisada — 9 modelos" icon="🤖" accent={C.green}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
                      <span className="badge badge-blue">Target: {ml.target_usado}</span>
                      <span className="badge badge-green">Mejor: {ml.mejor_modelo || "—"}</span>
                      {ml.xgboost_disponible && <span className="badge badge-purple">XGBoost ✓</span>}
                      {ml.lightgbm_disponible && <span className="badge badge-gold">LightGBM ✓</span>}
                    </div>

                    {ml.conversion_target && (
                      <InfoBox color={C.accent3}>
                        <Txt small>⚙️ {ml.conversion_target}</Txt>
                      </InfoBox>
                    )}

                    <OHEInfo ohe_info={ml.ohe_info} />

                    <Grid2>
                      <PlotBox title="Partición de datos">
                        <Plot
                          data={[{
                            labels: ["Entrenamiento 70%", "Validación 15%", "Prueba 15%"],
                            values: [70, 15, 15],
                            type: "pie",
                            hole: 0.5,
                            marker: { colors: [C.accent, C.accent2, C.green] },
                          }]}
                          layout={{ ...plotLayout(""), height: 250 }}
                          config={{ responsive: true, displayModeBar: false }}
                          style={{ width: "100%" }}
                        />
                      </PlotBox>
                      <RadarMejorModelo modelos={ml.resultados_modelos || []} mejor={ml.mejor_modelo} />
                    </Grid2>

                    {ml.interpretacion?.map((x, i) => <Txt key={i} small>• {x}</Txt>)}

                    <h3 style={{ color: C.muted, fontSize: 13, textTransform: "uppercase", letterSpacing: ".08em", margin: "20px 0 12px" }}>
                      Tabla comparativa — todos los modelos (ordenados por F1-Score)
                    </h3>
                    <TablaModelos data={ml.resultados_modelos} mejor={ml.mejor_modelo} />

                    <div style={{ marginTop: 20 }}>
                      <GraficoComparativa modelos={ml.resultados_modelos || []} />
                    </div>

                    {ml.mejor_modelo && (
                      <InfoBox color={C.green}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span style={{ fontSize: 32 }}>🏆</span>
                          <div>
                            <p style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: ".08em" }}>Mejor modelo seleccionado</p>
                            <p style={{ fontSize: 26, fontWeight: 800, color: C.green }}>{ml.mejor_modelo}</p>
                            <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
                              Seleccionado por mayor F1-Score ponderado sobre el conjunto de prueba
                            </p>
                          </div>
                        </div>
                      </InfoBox>
                    )}
                  </Panel>
                </section>

                {/* ── ROC ── */}
                <section id="evaluacion">
                  <Panel title="Curvas ROC comparativas" icon="📈" accent={C.pink}>
                    {ml.roc_comparativas?.length > 0 ? (
                      <PlotBox title="ROC — comparativa todos los modelos binarios">
                        <Plot
                          data={[
                            ...ml.roc_comparativas.map((r, i) => ({
                              x: r.fpr || [],
                              y: r.tpr || [],
                              type: "scatter",
                              mode: "lines",
                              name: `${r.modelo} (AUC=${r.auc ?? "—"})`,
                              line: { color: PLOT_COLORS[i % PLOT_COLORS.length], width: 2 },
                            })),
                            {
                              x: [0, 1], y: [0, 1],
                              type: "scatter",
                              mode: "lines",
                              name: "Referencia (AUC=0.5)",
                              line: { dash: "dot", color: C.muted, width: 1 },
                            },
                          ]}
                          layout={{ ...plotLayout(""), height: 440 }}
                          config={{ responsive: true, displayModeBar: false }}
                          style={{ width: "100%" }}
                        />
                      </PlotBox>
                    ) : (
                      <Txt muted small>
                        Sin curvas ROC comparativas. Puede ocurrir con clasificación multiclase o modelos sin probabilidades.
                      </Txt>
                    )}
                  </Panel>
                </section>

                {/* ── MATRIZ ── */}
                <section id="matriz">
                  <Panel title="Matriz de confusión" icon="🔲" accent={C.accent3}>
                    {ml.matriz_confusion?.length > 0 ? (
                      <PlotBox title={`Heatmap — ${ml.mejor_modelo || "mejor modelo"}`}>
                        <Plot
                          data={[{
                            z: ml.matriz_confusion,
                            x: ml.matriz_labels || ml.clases || [],
                            y: ml.matriz_labels || ml.clases || [],
                            type: "heatmap",
                            colorscale: [[0, C.surface],[0.5, C.accent2 + "88"],[1, C.accent]],
                            showscale: true,
                            text: ml.matriz_confusion.map(row => row.map(String)),
                            texttemplate: "%{text}",
                            textfont: { color: "white", size: 14, family: "JetBrains Mono" },
                          }]}
                          layout={{ ...plotLayout(""), height: 380 }}
                          config={{ responsive: true, displayModeBar: false }}
                          style={{ width: "100%" }}
                        />
                      </PlotBox>
                    ) : (
                      <Txt muted small>No se generó matriz de confusión.</Txt>
                    )}

                    {ml.interpretacion_matriz?.length > 0 && (
                      <InfoBox color={C.accent3}>
                        {ml.interpretacion_matriz.map((t, i) => <Txt key={i} small>• {t}</Txt>)}
                      </InfoBox>
                    )}
                  </Panel>
                </section>
              </>
            )}

            {/* ── INTERPRETACIÓN FINAL ── */}
            <section id="interpretacion">
              <Panel title="Interpretación final del análisis" icon="💡" accent={C.accent}>
                <Txt>
                  El sistema ejecutó un pipeline completo de minería de datos: carga universal de CSV,
                  EDA automático, detección y codificación de columnas, clustering y clasificación con
                  múltiples modelos.
                </Txt>
                <Txt small muted>
                  Todas las columnas categóricas fueron transformadas con One-Hot Encoding, asegurando que
                  <strong> todos los modelos usen todas las columnas disponibles</strong> sin pérdida de información.
                </Txt>
                {ml?.tipo === "clasificacion" && (
                  <InfoBox color={C.green}>
                    <Txt small bold>
                      🏆 Mejor modelo identificado: {ml.mejor_modelo || "no disponible"}
                    </Txt>
                    <Txt small muted>
                      Se evaluaron {ml.resultados_modelos?.length || 0} modelos. El mejor fue seleccionado
                      por F1-Score ponderado sobre el conjunto de prueba independiente.
                      La curva ROC y la matriz de confusión permiten validar visualmente el rendimiento.
                    </Txt>
                  </InfoBox>
                )}
                {cl && (
                  <Txt small muted>
                    El clustering identificó {cl.mejor_k || "N/A"} grupos naturales en los datos con
                    silhouette={cl.mejor_silhouette ?? "N/A"}. El dendrograma muestra la estructura jerárquica.
                  </Txt>
                )}
                <Txt small muted>
                  Este análisis fue generado automáticamente por el Pipeline ML Pro. Los resultados
                  deben interpretarse en contexto del dominio del problema.
                </Txt>
              </Panel>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
