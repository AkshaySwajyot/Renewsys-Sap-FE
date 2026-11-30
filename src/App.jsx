import { useEffect, useState } from "react";
import axios from "axios";
import {
  ArrowLeft,
  Check,
  FileText,
  Flag,
  Folder,
  FolderOpen,
  RotateCcw,
  Save,
  XCircle
} from "lucide-react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "https://sap.hub.swajyot.co.in:9096/api";

const TCODE_MAP = {
  "": "SMEN",
  SMEN: "SMEN",
  CO01: "CO01",
  CO02: "CO02",
  CO03: "CO02",
  MM03: "MM03",
  WE02: "WE02",
  WE05: "WE02"
};

const TITLE_MAP = {
  SMEN: "SAP Easy Access  -  User Menu for PLANT_MGR",
  CO01: "Production order Create: Header",
  CO02: "Production Order Information System (CO02 / COOIS)",
  MM03: "Display Material & BOM (MM03 / CS03)",
  WE02: "IDoc List  -  SAP Integration Monitor (WE02)"
};

export default function App() {
  const [systemView, setSystemView] = useState("SAP_GUI"); // "SAP_GUI" | "MES"
  const [tcode, setTcode] = useState("SMEN");
  const [okCode, setOkCode] = useState("");
  const [co01Tab, setCo01Tab] = useState("header");
  const [apiOnline, setApiOnline] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ text: "Enter a T-Code (e.g. CO01, CO02, MM03, WE02) or double-click the SAP Menu.", isError: false });

  const [materials, setMaterials] = useState([]);
  const [orders, setOrders] = useState([]);
  const [idocs, setIdocs] = useState([]);
  const [mesOrders, setMesOrders] = useState([]);
  const [selectedDocnum, setSelectedDocnum] = useState(null);

  const today = new Date().toISOString().slice(0, 10);
  const twoDaysLater = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const [form, setForm] = useState({
    matnr: "FG-EV-MOTOR-100",
    auart: "PP01",
    gamng: 10,
    gstrp: today,
    gltrp: twoDaysLater,
    protocol: "REST"
  });

  const [mesInputs, setMesInputs] = useState({});

  const notify = (text, isError = false) => setStatusMsg({ text, isError });

  const refreshAll = async () => {
    try {
      const [matRes, ordRes, idocRes, mesRes] = await Promise.all([
        axios.get(`${API_BASE}/materials`),
        axios.get(`${API_BASE}/orders`),
        axios.get(`${API_BASE}/idocs`),
        axios.get(`${API_BASE}/mes/orders`)
      ]);
      setMaterials(matRes.data.materials || []);
      setOrders(ordRes.data.orders || []);
      const fetchedIdocs = idocRes.data.idocs || [];
      setIdocs(fetchedIdocs);
      if (fetchedIdocs.length > 0 && !selectedDocnum) {
        setSelectedDocnum(fetchedIdocs[0].docnum);
      }
      setMesOrders(mesRes.data.mesOrders || []);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
      notify("Backend offline at http://localhost:8080 (Check Spring Boot & PostgreSQL Sap_db).", true);
    }
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const executeOkCode = (e) => {
    e.preventDefault();
    const raw = okCode.trim().toUpperCase();
    if (raw === "MES" || raw === "/NMES") {
      setSystemView("MES");
      setOkCode("");
      return;
    }
    const cleaned = raw.replace(/^\/N/, "");
    if (TCODE_MAP[cleaned]) {
      setSystemView("SAP_GUI");
      setTcode(TCODE_MAP[cleaned]);
      notify(`Transaction ${raw || "/n"} started.`);
      setOkCode("");
    } else {
      notify(`Transaction ${raw} does not exist. Try CO01, CO02, MM03, WE02, or /n.`, true);
    }
  };

  const handleCreateOrder = async (e) => {
    if (e) e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/orders`, {
        ...form,
        gamng: Number(form.gamng)
      });
      notify(res.data.message);
      await refreshAll();
      setTcode("CO02");
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleReleaseOrder = async (aufnr, protocol) => {
    try {
      const res = await axios.post(`${API_BASE}/orders/${aufnr}/release`, { protocol });
      if (res.data.idoc?.docnum) setSelectedDocnum(res.data.idoc.docnum);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleConfirmMes = async (aufnr, remaining) => {
    const input = mesInputs[aufnr] || { goodQty: Math.min(5, remaining), scrapQty: 0 };
    try {
      const res = await axios.post(`${API_BASE}/mes/orders/${aufnr}/confirm`, {
        goodQty: Number(input.goodQty || 0),
        scrapQty: Number(input.scrapQty || 0)
      });
      if (res.data.idoc?.docnum) setSelectedDocnum(res.data.idoc.docnum);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleSimulateWorkflow = async (aufnr) => {
    try {
      const res = await axios.post(`${API_BASE}/orders/${aufnr}/simulate-mes`);
      if (res.data.idoc?.docnum) setSelectedDocnum(res.data.idoc.docnum);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleReset = async () => {
    try {
      const res = await axios.post(`${API_BASE}/reset`);
      setSelectedDocnum(null);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const selectedIdoc = idocs.find((d) => d.docnum === selectedDocnum) || idocs[0] || null;

  return (
    <div>
      {/* Top Simulator Switcher: Clearly separates SAP ERP from External MES */}
      <div className="sys-switcher">
        <div className="sys-switcher-tabs">
          <button
            className={`sys-btn ${systemView === "SAP_GUI" ? "active-sap" : ""}`}
            onClick={() => setSystemView("SAP_GUI")}
          >
            1. SAP ERP (SAP GUI — Client 100)
          </button>
          <button
            className={`sys-btn ${systemView === "MES" ? "active-mes" : ""}`}
            onClick={() => setSystemView("MES")}
          >
            2. External MES System (Shop Floor) [{mesOrders.length}]
          </button>
        </div>
        <div className="sys-right">
          <span className="api-dot">
            <span className={apiOnline ? "dot-green" : "dot-red"} />
            Java + Sap_db: {apiOnline ? "Connected" : "Offline"}
          </span>
          <button className="reset-link" onClick={handleReset}>
            <RotateCcw size={11} style={{ marginRight: 4 }} />
            Reset Sap_db
          </button>
        </div>
      </div>

      {/* === SYSTEM 1: AUTHENTIC SAP GUI (CLASSIC SAP ERP) === */}
      {systemView === "SAP_GUI" && (
        <div className="sapgui-window">
          {/* 1. SAP Menu Bar */}
          <div className="sapgui-menubar">
            <span>Order</span>
            <span>Edit</span>
            <span>Goto</span>
            <span>Extras</span>
            <span>Settings</span>
            <span>System</span>
            <span>Help</span>
          </div>

          {/* 2. SAP Standard Toolbar */}
          <div className="sapgui-toolbar">
            <form onSubmit={executeOkCode} className="okcode-wrap">
              <button type="submit" className="okcode-check" title="Enter (Execute T-Code)">
                <Check size={12} />
              </button>
              <input
                className="okcode-input"
                type="text"
                value={okCode}
                onChange={(e) => setOkCode(e.target.value)}
                placeholder="CO01, CO02, WE02..."
              />
            </form>

            <div className="gui-sep" />
            <button
              className="gui-icon-btn"
              title="Save (Ctrl+S)"
              disabled={tcode !== "CO01"}
              onClick={() => tcode === "CO01" && handleCreateOrder()}
            >
              <Save size={14} color="#0a6ed1" /> Save
            </button>
            <button className="gui-icon-btn" title="Back (F3)" onClick={() => setTcode("SMEN")}>
              <ArrowLeft size={14} color="#15803d" /> Back
            </button>
            <button className="gui-icon-btn" title="Exit (Shift+F3)" onClick={() => setTcode("SMEN")}>
              <XCircle size={14} color="#b91c1c" /> Exit
            </button>
          </div>

          {/* 3. SAP Title Bar */}
          <div className="sapgui-titlebar">
            <span>{TITLE_MAP[tcode]}</span>
            <span style={{ fontSize: 11, fontWeight: 400 }}>T-Code: {tcode}</span>
          </div>

          {/* 4. SAP Application Toolbar */}
          <div className="sapgui-apptoolbar">
            <button className={`sapgui-btn ${tcode === "CO01" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("CO01")}>
              Create Order (CO01)
            </button>
            <button className={`sapgui-btn ${tcode === "CO02" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("CO02")}>
              Orders &amp; Release (CO02)
            </button>
            <button className={`sapgui-btn ${tcode === "MM03" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("MM03")}>
              Material &amp; BOM (MM03)
            </button>
            <button className={`sapgui-btn ${tcode === "WE02" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("WE02")}>
              IDoc Monitor (WE02) [{idocs.length}]
            </button>
          </div>

          {/* 5. Main SAP GUI Workspace (Left Easy Access Tree + Right Screen) */}
          <div className="sapgui-body">
            <aside className="sapgui-tree">
              <div className="tree-folder">
                <FolderOpen size={14} color="#d97706" /> SAP Menu
              </div>
              <div className="tree-group">
                <div className="tree-folder">
                  <Folder size={14} color="#d97706" /> Logistics → Production
                </div>
                <div className="tree-group">
                  <div className={`tree-item ${tcode === "CO01" ? "active" : ""}`} onClick={() => setTcode("CO01")}>
                    <FileText size={13} color="#0a6ed1" />
                    <span className="tree-tcode">CO01</span> Create Production Order
                  </div>
                  <div className={`tree-item ${tcode === "CO02" ? "active" : ""}`} onClick={() => setTcode("CO02")}>
                    <FileText size={13} color="#0a6ed1" />
                    <span className="tree-tcode">CO02</span> Change / Release Order
                  </div>
                </div>

                <div className="tree-folder">
                  <Folder size={14} color="#d97706" /> Materials Management
                </div>
                <div className="tree-group">
                  <div className={`tree-item ${tcode === "MM03" ? "active" : ""}`} onClick={() => setTcode("MM03")}>
                    <FileText size={13} color="#0a6ed1" />
                    <span className="tree-tcode">MM03</span> Display Material &amp; BOM
                  </div>
                </div>

                <div className="tree-folder">
                  <Folder size={14} color="#d97706" /> Tools → ALE / IDoc
                </div>
                <div className="tree-group">
                  <div className={`tree-item ${tcode === "WE02" ? "active" : ""}`} onClick={() => setTcode("WE02")}>
                    <FileText size={13} color="#0a6ed1" />
                    <span className="tree-tcode">WE02</span> IDoc List (SAP → MES)
                  </div>
                </div>
              </div>
            </aside>

            <main className="sapgui-screen">
              {/* SMEN: SAP EASY ACCESS */}
              {tcode === "SMEN" && (
                <div>
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">Welcome to SAP ERP (SAP GUI Classic Interface)</div>
                    <p style={{ fontSize: 13, marginBottom: 10 }}>
                      Real SAP ERP uses this <strong>SAP GUI</strong> layout: a top <strong>OK-Code box</strong> (for T-Codes like <code>CO01</code>), a <strong>Left Menu Tree</strong>, and structured <strong>Data Tables / Tabs</strong>.
                    </p>
                    <p style={{ fontSize: 13, marginBottom: 12 }}>
                      <strong>How SAP sends data to MES:</strong> SAP ERP does <em>not</em> include MES inside itself. When a planner releases a Production Order in <code>CO02</code>, SAP generates an <strong>IDoc (<code>LOIPRO05</code>)</strong>, <strong>OData REST call</strong>, or <strong>BAPI</strong> and sends it over the network to the external <strong>MES System</strong> (switch to Tab 2 above to see the MES side!).
                    </p>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="sapgui-btn sapgui-btn-primary" onClick={() => setTcode("CO01")}>
                        Step 1: Create Order (CO01)
                      </button>
                      <button className="sapgui-btn" onClick={() => setTcode("CO02")}>
                        Step 2: Release to MES (CO02)
                      </button>
                      <button className="sapgui-btn" onClick={() => setTcode("WE02")}>
                        Step 3: Inspect IDoc (WE02)
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* CO01: CREATE PRODUCTION ORDER */}
              {tcode === "CO01" && (
                <form onSubmit={handleCreateOrder}>
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">Order Identification</div>
                    <div className="sapgui-form-grid">
                      <label>Material (MATNR)</label>
                      <select
                        className="sapgui-select"
                        value={form.matnr}
                        onChange={(e) => setForm({ ...form, matnr: e.target.value })}
                      >
                        {materials.map((m) => (
                          <option key={m.matnr} value={m.matnr}>
                            {m.matnr} — {m.maktx}
                          </option>
                        ))}
                      </select>

                      <label>Production Plant (WERKS)</label>
                      <input className="sapgui-input" value="1000 (Main EV Plant)" readOnly />

                      <label>Order Type (AUART)</label>
                      <select
                        className="sapgui-select"
                        value={form.auart}
                        onChange={(e) => setForm({ ...form, auart: e.target.value })}
                      >
                        <option value="PP01">PP01 - Standard Production Order</option>
                        <option value="PP02">PP02 - Rework Production Order</option>
                      </select>
                    </div>
                  </div>

                  <div className="sapgui-tabs">
                    <button type="button" className={`sapgui-tab ${co01Tab === "header" ? "active" : ""}`} onClick={() => setCo01Tab("header")}>
                      General (Quantities &amp; Dates)
                    </button>
                    <button type="button" className={`sapgui-tab ${co01Tab === "mes" ? "active" : ""}`} onClick={() => setCo01Tab("mes")}>
                      MES Integration Settings
                    </button>
                  </div>

                  <div className="sapgui-tab-panel">
                    {co01Tab === "header" && (
                      <div className="sapgui-form-grid">
                        <label>Total Qty (GAMNG)</label>
                        <input
                          type="number"
                          min="1"
                          className="sapgui-input"
                          value={form.gamng}
                          onChange={(e) => setForm({ ...form, gamng: e.target.value })}
                          required
                        />
                        <label>Basic Start (GSTRP)</label>
                        <input
                          type="date"
                          className="sapgui-input"
                          value={form.gstrp}
                          onChange={(e) => setForm({ ...form, gstrp: e.target.value })}
                        />
                        <label>Basic Finish (GLTRP)</label>
                        <input
                          type="date"
                          className="sapgui-input"
                          value={form.gltrp}
                          onChange={(e) => setForm({ ...form, gltrp: e.target.value })}
                        />
                      </div>
                    )}

                    {co01Tab === "mes" && (
                      <div className="sapgui-form-grid">
                        <label>Outbound Protocol</label>
                        <select
                          className="sapgui-select"
                          value={form.protocol}
                          onChange={(e) => setForm({ ...form, protocol: e.target.value })}
                        >
                          <option value="REST">REST API (JSON over HTTP POST)</option>
                          <option value="IDOC">SAP IDoc (LOIPRO05 via WE20)</option>
                          <option value="BAPI">RFC / BAPI (SM59 Destination)</option>
                        </select>
                        <label>Logical System</label>
                        <input className="sapgui-input" value="MES_1000 (External Shop Floor)" readOnly />
                      </div>
                    )}

                    <div style={{ marginTop: 14 }}>
                      <button type="submit" className="sapgui-btn sapgui-btn-primary">
                        <Save size={13} /> Save Production Order (Ctrl+S)
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* CO02: PRODUCTION ORDERS ALV GRID */}
              {tcode === "CO02" && (
                <div className="sapgui-groupbox">
                  <div className="sapgui-groupbox-title">Production Orders (Tables: AUFK / AFKO) — Click Release Flag to Send to MES</div>
                  <table className="alv-table">
                    <thead>
                      <tr>
                        <th>Order (AUFNR)</th>
                        <th>Material</th>
                        <th>Description</th>
                        <th>Target Qty</th>
                        <th>Yield / Scrap</th>
                        <th>System Status</th>
                        <th>Protocol</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.aufnr}>
                          <td><code>{o.aufnr}</code></td>
                          <td><strong>{o.matnr}</strong></td>
                          <td>{o.maktx}</td>
                          <td>{o.gamng} {o.gmein}</td>
                          <td>{o.igmng} / {o.iasmg}</td>
                          <td><span className={`sap-badge badge-${o.status.toLowerCase()}`}>{o.status}</span></td>
                          <td><code>{o.protocol}</code></td>
                          <td>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              {o.status === "CRTD" ? (
                                <button className="sapgui-btn sapgui-btn-primary" onClick={() => handleReleaseOrder(o.aufnr, o.protocol)}>
                                  <Flag size={12} color="#15803d" /> Release &amp; Send ({o.protocol})
                                </button>
                              ) : (
                                <button className="sapgui-btn" onClick={() => setSystemView("MES")}>
                                  Open in MES →
                                </button>
                              )}
                              {o.status !== "CNF" && (
                                <button className="sapgui-btn" onClick={() => handleSimulateWorkflow(o.aufnr)} title="Auto-complete full SAP → REST → MES → SAP workflow">
                                  Auto-Complete Workflow
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* MM03: MATERIAL MASTER & BOM */}
              {tcode === "MM03" && (
                <div>
                  {materials.map((m) => (
                    <div key={m.matnr} className="sapgui-groupbox">
                      <div className="sapgui-groupbox-title">
                        Material: {m.matnr} — {m.maktx} (Type: {m.mtart}, Plant: {m.werks})
                      </div>
                      <p style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Bill of Materials (STPO):</p>
                      <table className="alv-table" style={{ marginBottom: 10 }}>
                        <thead>
                          <tr><th>Item</th><th>Component</th><th>Description</th><th>Qty</th><th>UoM</th></tr>
                        </thead>
                        <tbody>
                          {m.bom.map((b) => (
                            <tr key={b.posnr}>
                              <td>{b.posnr}</td><td>{b.idnrk}</td><td>{b.maktx}</td><td>{b.menge}</td><td>{b.meins}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Routing Operations (PLPO):</p>
                      <table className="alv-table">
                        <thead>
                          <tr><th>Op</th><th>Work Center</th><th>Operation Description</th><th>Std Time (min)</th></tr>
                        </thead>
                        <tbody>
                          {m.routing.map((r) => (
                            <tr key={r.vornr}>
                              <td>{r.vornr}</td><td>{r.arbpl}</td><td>{r.ltxa1}</td><td>{r.stdTimeMin}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {/* WE02: IDOC MONITOR */}
              {tcode === "WE02" && (
                <div className="split-pane">
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">IDoc Control Records (EDIDC)</div>
                    {idocs.length === 0 && <p style={{ fontSize: 12 }}>No IDocs yet. Release an order in CO02.</p>}
                    {idocs.map((d) => (
                      <div
                        key={d.docnum}
                        className={`idoc-item ${selectedIdoc?.docnum === d.docnum ? "active" : ""}`}
                        onClick={() => setSelectedDocnum(d.docnum)}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <strong>{d.mestyp}</strong>
                          <span className={`sap-badge ${d.status === "53" ? "badge-cnf" : "badge-rel"}`}>Status {d.status}</span>
                        </div>
                        <div style={{ fontSize: 11, color: "#475569" }}>{d.direction}</div>
                        <div style={{ fontSize: 11 }}>Order: {d.aufnr} · Doc: {d.docnum.slice(-6)}</div>
                      </div>
                    ))}
                  </div>
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">IDoc Data Segments (EDID4 / Payload)</div>
                    {!selectedIdoc ? (
                      <p style={{ fontSize: 12 }}>Select an IDoc on the left to inspect what SAP sent to MES.</p>
                    ) : (
                      <div style={{ fontSize: 12 }}>
                        <div><strong>Format:</strong> {selectedIdoc.format}</div>
                        <div><strong>Port / Endpoint:</strong> <code>{selectedIdoc.endpoint}</code></div>
                        <div><strong>Status:</strong> {selectedIdoc.status} — {selectedIdoc.statusText}</div>
                        <pre className="payload-pre">{JSON.stringify(selectedIdoc.payload, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </main>
          </div>

          {/* 6. Bottom SAP Status Bar */}
          <div className="sapgui-statusbar">
            <div className="sb-left">
              <span className={statusMsg.isError ? "sb-led-err" : "sb-led-ok"}>
                {statusMsg.isError ? "E" : "S"}
              </span>
              <span>{statusMsg.text}</span>
            </div>
            <div className="sb-right">
              <span>PRD (100)</span>
              <span>DB: Sap_db</span>
              <span>INS</span>
            </div>
          </div>
        </div>
      )}

      {/* === SYSTEM 2: EXTERNAL MES SYSTEM (SEPARATE FROM SAP) === */}
      {systemView === "MES" && (
        <div className="mes-window">
          <div className="mes-header">
            <div>
              <h2 style={{ color: "#2dd4bf" }}>External MES System — Factory Shop Floor</h2>
              <p style={{ fontSize: 13, color: "#94a3b8" }}>
                This is a separate system outside SAP. Orders released in SAP (CO02) arrive here via IDoc/OData/BAPI. Confirming here sends <code>CONF21</code> back to SAP.
              </p>
            </div>
            <button className="mes-btn-dark" onClick={() => setSystemView("SAP_GUI")}>
              ← Switch Back to SAP ERP
            </button>
          </div>

          <div className="mes-grid-dark">
            {mesOrders.length === 0 && (
              <div className="mes-card-dark">
                <h3>No Work Orders Received Yet</h3>
                <p style={{ fontSize: 13, color: "#94a3b8", marginTop: 6 }}>
                  Go to <strong>SAP ERP (CO02)</strong> and click <strong>Release &amp; Send to MES</strong>.
                </p>
              </div>
            )}
            {mesOrders.map((m) => {
              const remaining = Math.max(0, m.targetQty - (m.completedQty + m.scrapQty));
              const currentInput = mesInputs[m.aufnr] || { goodQty: Math.min(5, remaining), scrapQty: 0 };
              return (
                <div key={m.mesWorkOrderId} className="mes-card-dark">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <h3>{m.mesWorkOrderId}</h3>
                    <span className={`sap-badge ${m.shopFloorStatus === "COMPLETED" ? "badge-cnf" : "badge-rel"}`}>
                      {m.shopFloorStatus}
                    </span>
                  </div>
                  <p style={{ fontSize: 12, color: "#94a3b8", marginBottom: 4 }}>
                    From SAP Order: <strong>{m.aufnr}</strong> · {m.matnr} ({m.maktx})
                  </p>
                  <p style={{ fontSize: 12, color: "#5eead4", marginBottom: 8 }}>
                    Received via: <strong>{m.receivedVia}</strong> · Plant: <strong>{m.werks}</strong>
                  </p>
                  <p style={{ fontSize: 13, marginBottom: 10 }}>
                    <strong>Progress:</strong> {m.completedQty} Good / {m.scrapQty} Scrap / {m.targetQty} Target (Remaining: {remaining})
                  </p>

                  {/* Routing Operations Received from SAP */}
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 11, textTransform: "uppercase", color: "#94a3b8", fontWeight: 700, marginBottom: 4 }}>
                      Routing Operations Received from SAP
                    </div>
                    <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 4, padding: "6px 8px", fontSize: 12 }}>
                      {(m.operations || []).map((op) => (
                        <div key={op.vornr} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px dashed #1e293b" }}>
                          <span>{op.vornr} · {op.ltxa1} <code style={{ background: "#1e293b", color: "#38bdf8" }}>{op.arbpl}</code> ({op.stdTimeMin}m)</span>
                          <span style={{ color: "#2dd4bf", fontWeight: 700 }}>{op.opStatus}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* BOM Components Received from SAP */}
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 11, textTransform: "uppercase", color: "#94a3b8", fontWeight: 700, marginBottom: 4 }}>
                      BOM Components Required (from SAP)
                    </div>
                    <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 4, padding: "6px 8px", fontSize: 12 }}>
                      {(m.components || []).map((c) => (
                        <div key={c.posnr} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px dashed #1e293b" }}>
                          <span>{c.posnr} · {c.idnrk} ({c.maktx})</span>
                          <strong>{c.requiredQty} {c.meins}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  {remaining > 0 ? (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <label style={{ fontSize: 12 }}>Good:</label>
                      <input
                        type="number"
                        className="mes-input-dark"
                        min="0"
                        max={remaining}
                        value={currentInput.goodQty}
                        onChange={(e) => setMesInputs({ ...mesInputs, [m.aufnr]: { ...currentInput, goodQty: e.target.value } })}
                      />
                      <label style={{ fontSize: 12 }}>Scrap:</label>
                      <input
                        type="number"
                        className="mes-input-dark"
                        min="0"
                        max={remaining}
                        value={currentInput.scrapQty}
                        onChange={(e) => setMesInputs({ ...mesInputs, [m.aufnr]: { ...currentInput, scrapQty: e.target.value } })}
                      />
                      <button className="mes-btn-dark" onClick={() => handleConfirmMes(m.aufnr, remaining)}>
                        Send Confirmation to SAP (CONF21)
                      </button>
                    </div>
                  ) : (
                    <p style={{ fontSize: 12, color: "#4ade80", fontWeight: 700 }}>
                      Completed &amp; Confirmed in SAP (Status: CNF)
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
