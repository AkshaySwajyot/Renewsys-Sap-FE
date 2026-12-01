import { useEffect, useState } from "react";
import axios from "axios";
import {
  ArrowLeft,
  Check,
  FileText,
  Flag,
  Folder,
  FolderOpen,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  Shield,
  Users,
  XCircle
} from "lucide-react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";

const TCODE_MAP = {
  "": "SMEN",
  SMEN: "SMEN",
  CO01: "CO01",
  CO02: "CO02",
  CO03: "CO02",
  CO14: "CO14",
  MM03: "MM03",
  WE02: "WE02",
  WE05: "WE02",
  SM59: "SM59",
  SU01: "SU01",
  SM20: "SU01"
};

const TITLE_MAP = {
  SMEN: "SAP Easy Access  -  User Menu",
  CO01: "Production order Create: Header",
  CO02: "Production Order Information System (CO02 / COOIS)",
  CO14: "Display MES Order Acknowledgments & Work Reports (CO14)",
  MM03: "Display Material & BOM (MM03 / CS03)",
  WE02: "IDoc / REST List  -  SAP Integration Monitor (WE02)",
  SM59: "Configuration of RFC / REST Connections & API Security (SM59)",
  SU01: "User Maintenance & Security Audit Log (SU01 / SM20)"
};

export default function App() {
  const [session, setSession] = useState(() => {
    const saved = localStorage.getItem("sap_session");
    return saved ? JSON.parse(saved) : null;
  });
  const [loginForm, setLoginForm] = useState({ username: "PLANT_MGR", password: "", client: "100" });
  const [loginError, setLoginError] = useState("");

  const [tcode, setTcode] = useState("SMEN");
  const [okCode, setOkCode] = useState("");
  const [co01Tab, setCo01Tab] = useState("header");
  const [apiOnline, setApiOnline] = useState(false);
  const [statusMsg, setStatusMsg] = useState({
    text: "Logged in. Enter a T-Code (CO01, CO02, CO14, MM03, WE02, SM59, SU01) or use SAP Menu.",
    isError: false
  });

  const [materials, setMaterials] = useState([]);
  const [orders, setOrders] = useState([]);
  const [idocs, setIdocs] = useState([]);
  const [workReports, setWorkReports] = useState([]);
  const [selectedDocnum, setSelectedDocnum] = useState(null);
  const [selectedMatnr, setSelectedMatnr] = useState("FG-EV-MOTOR-100");
  const [simQty, setSimQty] = useState(1);

  // Admin state (SM59, SU01, SM20)
  const [sm59, setSm59] = useState({ targetUrl: "", apiKey: "", hmacSecret: "" });
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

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

  const notify = (text, isError = false) => setStatusMsg({ text, isError });

  const authHeaders = () => (session?.token ? { Authorization: `Bearer ${session.token}` } : {});

  const refreshAll = async () => {
    if (!session?.token) return;
    try {
      const headers = authHeaders();
      const [matRes, ordRes, repRes] = await Promise.all([
        axios.get(`${API_BASE}/materials`, { headers }).catch(() => ({ data: { materials: [] } })),
        axios.get(`${API_BASE}/orders`, { headers }).catch(() => ({ data: { orders: [] } })),
        axios.get(`${API_BASE}/work-reports`, { headers }).catch(() => ({ data: { reports: [] } }))
      ]);

      setMaterials(matRes.data.materials || []);
      setOrders(ordRes.data.orders || []);
      setWorkReports(repRes.data.reports || []);

      const idocRes = await axios.get(`${API_BASE}/idocs`, { headers }).catch(() => ({ data: { idocs: [] } }));
      const fetchedIdocs = idocRes.data.idocs || [];
      setIdocs(fetchedIdocs);
      if (fetchedIdocs.length > 0 && !selectedDocnum) {
        setSelectedDocnum(fetchedIdocs[0].docnum);
      }

      // Admin endpoints (only succeed if authorized)
      axios.get(`${API_BASE}/admin/sm59`, { headers }).then((r) => setSm59(r.data)).catch(() => { });
      axios.get(`${API_BASE}/admin/users`, { headers }).then((r) => setUsers(r.data.users || [])).catch(() => { });
      axios.get(`${API_BASE}/admin/audit`, { headers }).then((r) => setAuditLogs(r.data.logs || [])).catch(() => { });

      setApiOnline(true);
    } catch {
      setApiOnline(false);
    }
  };

  useEffect(() => {
    if (session?.token) {
      refreshAll();
    }
  }, [session]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, {
        username: loginForm.username,
        password: loginForm.password
      });
      localStorage.setItem("sap_session", JSON.stringify(res.data));
      setSession(res.data);
      setTcode("SMEN");
      notify(`Logged in as ${res.data.username} (${res.data.role}) in Client 100.`);
    } catch (err) {
      setLoginError(err.response?.data?.error || "Cannot reach SAP backend.");
    }
  };

  const handleLogoff = () => {
    localStorage.removeItem("sap_session");
    setSession(null);
    setOrders([]);
    setIdocs([]);
    setUsers([]);
    setAuditLogs([]);
  };

  const executeOkCode = (e) => {
    e.preventDefault();
    const raw = okCode.trim().toUpperCase();
    const cleaned = raw.replace(/^\/N/, "");
    if (TCODE_MAP[cleaned]) {
      setTcode(TCODE_MAP[cleaned]);
      notify(`Transaction ${raw || "/n"} started.`);
      setOkCode("");
    } else {
      notify(`Transaction ${raw} does not exist. Try CO01, CO02, CO14, MM03, WE02, SM59, SU01, or /n.`, true);
    }
  };

  const handleCreateOrder = async (e) => {
    if (e) e.preventDefault();
    try {
      const res = await axios.post(
        `${API_BASE}/orders`,
        { ...form, gamng: Number(form.gamng) },
        { headers: authHeaders() }
      );
      notify(res.data.message);
      await refreshAll();
      setTcode("CO02");
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleReleaseOrder = async (aufnr, protocol) => {
    try {
      const res = await axios.post(
        `${API_BASE}/orders/${aufnr}/release`,
        { protocol },
        { headers: authHeaders() }
      );
      if (res.data.idoc?.docnum) setSelectedDocnum(res.data.idoc.docnum);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleSimulateWorkflow = async (aufnr) => {
    try {
      const res = await axios.post(`${API_BASE}/orders/${aufnr}/simulate-mes`, {}, { headers: authHeaders() });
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

  const handleSaveSm59 = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/admin/sm59`, sm59, { headers: authHeaders() });
      setSm59(res.data.config);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleToggleLock = async (username, currentLocked) => {
    try {
      const res = await axios.post(
        `${API_BASE}/admin/users/${username}/lock`,
        { locked: !currentLocked },
        { headers: authHeaders() }
      );
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const handleReset = async () => {
    try {
      const res = await axios.post(`${API_BASE}/reset`, {}, { headers: authHeaders() });
      setSelectedDocnum(null);
      notify(res.data.message);
      await refreshAll();
    } catch (err) {
      notify(err.response?.data?.error || err.message, true);
    }
  };

  const selectedIdoc = idocs.find((d) => d.docnum === selectedDocnum) || idocs[0] || null;

  // === SAP LOGON SCREEN ===
  if (!session) {
    return (
      <div className="sapgui-window" style={{ minHeight: "100vh", justifyContent: "center", alignItems: "center" }}>
        <div className="sapgui-groupbox" style={{ width: 430, boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
          <div className="sapgui-groupbox-title" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>SAP Logon — S/4HANA Test System (PRD)</span>
            <Lock size={14} color="#0a6ed1" />
          </div>

          <form onSubmit={handleLogin}>
            <div className="sapgui-form-grid" style={{ gridTemplateColumns: "120px 1fr", marginBottom: 14 }}>
              <label>Client</label>
              <input className="sapgui-input" value={loginForm.client} readOnly />

              <label>User</label>
              <input
                className="sapgui-input"
                value={loginForm.username}
                onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value.toUpperCase() })}
                required
              />

              <label>Password</label>
              <input
                type="password"
                className="sapgui-input"
                placeholder="sap123"
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                required
              />

              <label>Logon Language</label>
              <input className="sapgui-input" value="EN" readOnly />
            </div>

            {loginError && (
              <div style={{ color: "#b91c1c", fontSize: 12, marginBottom: 10, fontWeight: 700 }}>
                {loginError}
              </div>
            )}

            <button type="submit" className="sapgui-btn sapgui-btn-primary" style={{ width: "100%", justifyContent: "center", padding: "6px 12px" }}>
              Log On to SAP
            </button>
          </form>

          <div style={{ marginTop: 14, paddingTop: 10, borderTop: "1px solid #cbd5e1", fontSize: 11, color: "#334155" }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>Demo SAP Users (Password: <code>sap123</code>):</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="sapgui-btn" onClick={() => setLoginForm({ ...loginForm, username: "PLANT_MGR", password: "sap123" })}>
                PLANT_MGR (Full Access)
              </button>
              <button type="button" className="sapgui-btn" onClick={() => setLoginForm({ ...loginForm, username: "PLANNER", password: "sap123" })}>
                PLANNER (Create Only)
              </button>
              <button type="button" className="sapgui-btn" onClick={() => setLoginForm({ ...loginForm, username: "BASIS_ADMIN", password: "sap123" })}>
                BASIS_ADMIN (SM59 / SU01)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Top SAP System Header */}
      <div className="sys-switcher">
        <div className="sys-switcher-tabs">
          <span className="sys-btn active-sap" style={{ cursor: "default" }}>
            SAP S/4HANA ERP (Client 100 · User: {session.username} · {session.role})
          </span>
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
          <button className="reset-link" onClick={handleLogoff} style={{ color: "#fca5a5" }}>
            <LogOut size={11} style={{ marginRight: 4 }} />
            Log Off
          </button>
        </div>
      </div>

      <div className="sapgui-window">
          <div className="sapgui-menubar">
            <span>Order</span>
            <span>Edit</span>
            <span>Goto</span>
            <span>Extras</span>
            <span>Settings</span>
            <span>System</span>
            <span>Help</span>
          </div>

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
                placeholder="CO01, CO02, SM59, SU01..."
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

          <div className="sapgui-titlebar">
            <span>{TITLE_MAP[tcode]}</span>
            <span style={{ fontSize: 11, fontWeight: 400 }}>T-Code: {tcode} · User: {session.username}</span>
          </div>

          <div className="sapgui-apptoolbar" style={{ flexWrap: "wrap" }}>
            <button className={`sapgui-btn ${tcode === "CO01" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("CO01")}>
              Create Order (CO01)
            </button>
            <button className={`sapgui-btn ${tcode === "CO02" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("CO02")}>
              Orders &amp; Release (CO02)
            </button>
            <button className={`sapgui-btn ${tcode === "CO14" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("CO14")}>
              MES Work Reports (CO14) [{workReports.length}]
            </button>
            <button className={`sapgui-btn ${tcode === "MM03" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("MM03")}>
              Material &amp; BOM (MM03)
            </button>
            <button className={`sapgui-btn ${tcode === "WE02" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("WE02")}>
              IDoc Monitor (WE02) [{idocs.length}]
            </button>
            <button className={`sapgui-btn ${tcode === "SM59" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("SM59")}>
              <KeyRound size={12} /> MES API &amp; Keys (SM59)
            </button>
            <button className={`sapgui-btn ${tcode === "SU01" ? "sapgui-btn-primary" : ""}`} onClick={() => setTcode("SU01")}>
              <Shield size={12} /> Security &amp; Audit (SU01/SM20)
            </button>
          </div>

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
                  <div className={`tree-item ${tcode === "CO14" ? "active" : ""}`} onClick={() => setTcode("CO14")}>
                    <FileText size={13} color="#0a6ed1" />
                    <span className="tree-tcode">CO14</span> MES Work Reports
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
                  <Folder size={14} color="#d97706" /> Tools → ALE / Security
                </div>
                <div className="tree-group">
                  <div className={`tree-item ${tcode === "WE02" ? "active" : ""}`} onClick={() => setTcode("WE02")}>
                    <FileText size={13} color="#0a6ed1" />
                    <span className="tree-tcode">WE02</span> IDoc / REST Monitor
                  </div>
                  <div className={`tree-item ${tcode === "SM59" ? "active" : ""}`} onClick={() => setTcode("SM59")}>
                    <KeyRound size={13} color="#0a6ed1" />
                    <span className="tree-tcode">SM59</span> External MES API Config
                  </div>
                  <div className={`tree-item ${tcode === "SU01" ? "active" : ""}`} onClick={() => setTcode("SU01")}>
                    <Users size={13} color="#0a6ed1" />
                    <span className="tree-tcode">SU01</span> Users &amp; Audit (SM20)
                  </div>
                </div>
              </div>
            </aside>

            <main className="sapgui-screen">
              {/* SMEN */}
              {tcode === "SMEN" && (
                <div className="sapgui-groupbox">
                  <div className="sapgui-groupbox-title">Welcome, {session.fullName} ({session.role})</div>
                  <p style={{ fontSize: 13, marginBottom: 10 }}>
                    You are logged into <strong>SAP S/4HANA Test Server (Client 100)</strong> with SAP Authorization Objects: <code>{session.authObjects?.join(", ")}</code>.
                  </p>
                  <p style={{ fontSize: 13, marginBottom: 12 }}>
                    <strong>Testing with your friend&apos;s MES:</strong> Open <strong><code>SM59</code></strong> to point SAP&apos;s outbound REST API to your friend&apos;s MES URL, copy the <code>X-SAP-API-KEY</code> &amp; <code>HMAC Secret</code>, and test secure two-way communication.
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className="sapgui-btn sapgui-btn-primary" onClick={() => setTcode("SM59")}>
                      Configure Friend&apos;s MES URL (SM59)
                    </button>
                    <button className="sapgui-btn" onClick={() => setTcode("CO01")}>
                      Create Order (CO01)
                    </button>
                    <button className="sapgui-btn" onClick={() => setTcode("CO02")}>
                      Release &amp; Send (CO02)
                    </button>
                    <button className="sapgui-btn" onClick={() => setTcode("SU01")}>
                      View Security Audit (SM20)
                    </button>
                  </div>
                </div>
              )}

              {/* CO01 */}
              {tcode === "CO01" && (
                <form onSubmit={handleCreateOrder}>
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">Order Identification</div>
                    <div className="sapgui-form-grid">
                      <label>Material (MATNR)</label>
                      <select className="sapgui-select" value={form.matnr} onChange={(e) => setForm({ ...form, matnr: e.target.value })}>
                        {materials.map((m) => (
                          <option key={m.matnr} value={m.matnr}>{m.matnr} — {m.maktx}</option>
                        ))}
                      </select>
                      <label>Production Plant (WERKS)</label>
                      <input className="sapgui-input" value="1000 (Main EV Plant)" readOnly />
                      <label>Order Type (AUART)</label>
                      <select className="sapgui-select" value={form.auart} onChange={(e) => setForm({ ...form, auart: e.target.value })}>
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
                        <input type="number" min="1" className="sapgui-input" value={form.gamng} onChange={(e) => setForm({ ...form, gamng: e.target.value })} required />
                        <label>Basic Start (GSTRP)</label>
                        <input type="date" className="sapgui-input" value={form.gstrp} onChange={(e) => setForm({ ...form, gstrp: e.target.value })} />
                        <label>Basic Finish (GLTRP)</label>
                        <input type="date" className="sapgui-input" value={form.gltrp} onChange={(e) => setForm({ ...form, gltrp: e.target.value })} />
                      </div>
                    )}
                    {co01Tab === "mes" && (
                      <div className="sapgui-form-grid">
                        <label>Outbound Protocol</label>
                        <select className="sapgui-select" value={form.protocol} onChange={(e) => setForm({ ...form, protocol: e.target.value })}>
                          <option value="REST">REST API (JSON + HMAC-SHA256)</option>
                          <option value="IDOC">SAP IDoc (LOIPRO05 via WE20)</option>
                          <option value="BAPI">RFC / BAPI (SM59 Destination)</option>
                        </select>
                        <label>Logical System</label>
                        <input className="sapgui-input" value="MES_PLANT_1000 (SM59)" readOnly />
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

              {/* CO02 */}
              {tcode === "CO02" && (
                <div className="sapgui-groupbox">
                  <div className="sapgui-groupbox-title">Production Orders (Requires Auth Object: C_AFKO_RELEASE to Release)</div>
                  <table className="alv-table">
                    <thead>
                      <tr>
                        <th>Order (AUFNR)</th><th>Material</th><th>Description</th><th>Target Qty</th><th>Yield / Scrap</th><th>SAP Status</th><th>MES Ack Status</th><th>Action</th>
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
                          <td>
                            <span className={`sap-badge ${o.mesAckStatus === "COMPLETED" ? "badge-cnf" : o.mesAckStatus ? "badge-rel" : "badge-crtd"}`}>
                              {o.mesAckStatus || (o.mesSynced ? "SENT_TO_MES" : "NOT_SENT")}
                            </span>
                            {o.mesWorkOrderId && <div style={{ fontSize: 10, color: "#475569" }}>{o.mesWorkOrderId}</div>}
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              {o.status === "CRTD" ? (
                                <button className="sapgui-btn sapgui-btn-primary" onClick={() => handleReleaseOrder(o.aufnr, o.protocol)}>
                                  <Flag size={12} color="#15803d" /> Release &amp; Send ({o.protocol})
                                </button>
                              ) : (
                                <button className="sapgui-btn" onClick={() => setTcode("CO14")}>View Work Reports (CO14)</button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* CO14: MES ACKNOWLEDGMENTS & WORK REPORTS */}
              {tcode === "CO14" && (
                <div className="sapgui-groupbox">
                  <div className="sapgui-groupbox-title">CO14 — Inbound MES Order Acknowledgments &amp; Work Reports</div>
                  {workReports.length === 0 ? (
                    <p style={{ fontSize: 12 }}>
                      No MES acknowledgments or work reports received yet. Once the external MES calls <code>POST /api/ext/acknowledgments</code> or <code>POST /api/ext/confirmations</code>, every report appears here.
                    </p>
                  ) : (
                    <table className="alv-table">
                      <thead>
                        <tr>
                          <th>Time</th><th>Type</th><th>SAP Order</th><th>MES WO ID</th><th>Op / Work Center</th><th>Yield / Scrap</th><th>Reason / Hrs / Operator</th><th>Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workReports.map((r) => (
                          <tr key={r.id}>
                            <td style={{ fontSize: 11 }}>{new Date(r.receivedAt).toLocaleString()}</td>
                            <td>
                              <span className={`sap-badge ${r.reportType === "ORDER_ACK" ? "badge-rel" : "badge-cnf"}`}>
                                {r.reportType}
                              </span>
                            </td>
                            <td><code>{r.aufnr}</code></td>
                            <td><code>{r.mesWorkOrderId || "-"}</code></td>
                            <td>{r.operationNo || "-"} / {r.workCenter || "-"}</td>
                            <td><strong>{r.yieldQty}</strong> good / <strong>{r.scrapQty}</strong> scrap</td>
                            <td style={{ fontSize: 11 }}>
                              {r.varianceReason || "-"} · {r.machineHours || 0}h · {r.operatorId || "-"}
                            </td>
                            <td>{r.remarks || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* MM03: VISUAL MATERIAL MASTER, BOM & ROUTING */}
              {tcode === "MM03" && (() => {
                const activeMat = materials.find((m) => m.matnr === selectedMatnr) || materials[0];
                const qty = Math.max(1, Number(simQty) || 1);
                const totalCycleMin = activeMat
                  ? activeMat.routing.reduce((sum, r) => sum + Number(r.stdTimeMin || 0), 0)
                  : 0;

                return (
                  <div>
                    {/* Product Selector Bar */}
                    <div className="sapgui-groupbox">
                      <div className="sapgui-groupbox-title">
                        MM03 / CS03 / CA03 — Select a Finished Product to Inspect Its Recipe (BOM) &amp; Steps (Routing)
                      </div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {materials.map((m) => (
                            <button
                              key={m.matnr}
                              className={`sapgui-btn ${activeMat?.matnr === m.matnr ? "sapgui-btn-primary" : ""}`}
                              onClick={() => setSelectedMatnr(m.matnr)}
                            >
                              {m.maktx} (<code>{m.matnr}</code>)
                            </button>
                          ))}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                          <label><strong>Simulate Order Qty:</strong></label>
                          <input
                            type="number"
                            min="1"
                            max="500"
                            className="sapgui-input"
                            style={{ width: 70 }}
                            value={simQty}
                            onChange={(e) => setSimQty(e.target.value)}
                          />
                          <span>{activeMat?.meins || "EA"}</span>
                        </div>
                      </div>
                    </div>

                    {activeMat && (
                      <>
                        {/* Summary Banner: What is Material Master? */}
                        <div className="sapgui-groupbox" style={{ background: "#ffffff", borderLeft: "4px solid #0a6ed1" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                            <div>
                              <div style={{ fontSize: 15, fontWeight: 700, color: "#0b335c" }}>
                                {activeMat.maktx} <code style={{ fontSize: 12 }}>{activeMat.matnr}</code>
                              </div>
                              <div style={{ fontSize: 12, color: "#475569", marginTop: 4 }}>
                                <strong>Material Master (MARA):</strong> Type <code>{activeMat.mtart}</code> (Finished Good) · Plant <code>{activeMat.werks}</code> · Main Line <code>{activeMat.workCenter}</code> · Unit <code>{activeMat.meins}</code>
                              </div>
                            </div>
                            <button
                              className="sapgui-btn sapgui-btn-primary"
                              onClick={() => {
                                setForm({ ...form, matnr: activeMat.matnr, gamng: qty });
                                setTcode("CO01");
                              }}
                            >
                              + Create Production Order for {qty} {activeMat.meins} (CO01)
                            </button>
                          </div>
                        </div>

                        {/* Side-by-Side: BOM (Parts Needed) vs Routing (Assembly Steps) */}
                        <div className="split-pane" style={{ gridTemplateColumns: "1fr 1fr" }}>
                          {/* LEFT: BILL OF MATERIALS */}
                          <div className="sapgui-groupbox">
                            <div className="sapgui-groupbox-title">
                              1. Bill of Materials — BOM (CS03 / STPO): &quot;What Parts Are Needed?&quot;
                            </div>
                            <p style={{ fontSize: 12, color: "#475569", marginBottom: 10 }}>
                              Like a cooking recipe. To build <strong>{qty} {activeMat.meins}</strong> of <strong>{activeMat.maktx}</strong>, MES must issue these parts:
                            </p>
                            <table className="alv-table">
                              <thead>
                                <tr>
                                  <th>Item</th>
                                  <th>Part / Component</th>
                                  <th>Type</th>
                                  <th>Per 1 Unit</th>
                                  <th>Total for {qty}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {activeMat.bom.map((b) => (
                                  <tr key={b.posnr}>
                                    <td>{b.posnr}</td>
                                    <td>
                                      <strong>{b.maktx}</strong>
                                      <div style={{ fontSize: 11, color: "#475569" }}><code>{b.idnrk}</code></div>
                                    </td>
                                    <td>
                                      <span className={`sap-badge ${b.idnrk.startsWith("SFG") ? "badge-rel" : "badge-crtd"}`}>
                                        {b.idnrk.startsWith("SFG") ? "Semi-Fin" : "Raw"}
                                      </span>
                                    </td>
                                    <td>{b.menge} {b.meins}</td>
                                    <td><strong style={{ color: "#0a6ed1" }}>{b.menge * qty} {b.meins}</strong></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* RIGHT: ROUTING OPERATIONS */}
                          <div className="sapgui-groupbox">
                            <div className="sapgui-groupbox-title">
                              2. Routing — Work Steps (CA03 / PLPO): &quot;How &amp; Where Is It Built?&quot;
                            </div>
                            <p style={{ fontSize: 12, color: "#475569", marginBottom: 10 }}>
                              The exact factory steps &amp; machines. Total time: <strong>{totalCycleMin} min/unit</strong> (<strong>{totalCycleMin * qty} min</strong> for {qty} {activeMat.meins}).
                            </p>
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                              {activeMat.routing.map((r, idx) => (
                                <div
                                  key={r.vornr}
                                  style={{
                                    background: "#ffffff",
                                    border: "1px solid #b5c8dc",
                                    borderLeft: "4px solid #0a6ed1",
                                    padding: "8px 10px",
                                    fontSize: 12,
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center"
                                  }}
                                >
                                  <div>
                                    <div style={{ fontWeight: 700, color: "#0b335c" }}>
                                      Step {idx + 1} (Op {r.vornr}): {r.ltxa1}
                                    </div>
                                    <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>
                                      Work Center / Station: <code>{r.arbpl}</code>
                                    </div>
                                  </div>
                                  <div style={{ textAlign: "right" }}>
                                    <div style={{ fontWeight: 700, color: "#0a6ed1" }}>{r.stdTimeMin * qty} min</div>
                                    <div style={{ fontSize: 10, color: "#64748b" }}>({r.stdTimeMin}m / unit)</div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* WE02 */}
              {tcode === "WE02" && (
                <div className="split-pane">
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">IDoc / REST Control Records (EDIDC)</div>
                    {idocs.length === 0 && <p style={{ fontSize: 12 }}>No messages yet or insufficient authorization (S_IDOC_MON).</p>}
                    {idocs.map((d) => (
                      <div key={d.docnum} className={`idoc-item ${selectedIdoc?.docnum === d.docnum ? "active" : ""}`} onClick={() => setSelectedDocnum(d.docnum)}>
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
                    <div className="sapgui-groupbox-title">Payload Inspector (EDID4 / JSON)</div>
                    {!selectedIdoc ? (
                      <p style={{ fontSize: 12 }}>Select a message on the left.</p>
                    ) : (
                      <div style={{ fontSize: 12 }}>
                        <div><strong>Format:</strong> {selectedIdoc.format}</div>
                        <div><strong>Endpoint:</strong> <code>{selectedIdoc.endpoint}</code></div>
                        <div><strong>Status:</strong> {selectedIdoc.status} — {selectedIdoc.statusText}</div>
                        <pre className="payload-pre">{JSON.stringify(selectedIdoc.payload, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SM59: EXTERNAL MES API & SECURITY CONFIG */}
              {tcode === "SM59" && (
                <div>
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">SM59 — Destination: MES_PLANT_1000 (Connect Your Friend&apos;s MES)</div>
                    <form onSubmit={handleSaveSm59} className="sapgui-form-grid" style={{ gridTemplateColumns: "180px 1fr" }}>
                      <label>Target MES Webhook URL</label>
                      <input className="sapgui-input" value={sm59.targetUrl || ""} onChange={(e) => setSm59({ ...sm59, targetUrl: e.target.value })} />
                      <label>X-SAP-API-KEY</label>
                      <input className="sapgui-input" value={sm59.apiKey || ""} onChange={(e) => setSm59({ ...sm59, apiKey: e.target.value })} />
                      <label>HMAC-SHA256 Secret</label>
                      <input className="sapgui-input" value={sm59.hmacSecret || ""} onChange={(e) => setSm59({ ...sm59, hmacSecret: e.target.value })} />
                      <div />
                      <div>
                        <button type="submit" className="sapgui-btn sapgui-btn-primary">
                          <Save size={13} /> Save SM59 Config
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">External MES Integration Contract (Share with Your Friend&apos;s MES)</div>
                    <div style={{ fontSize: 12, lineHeight: 1.7 }}>
                      <p><strong>1. Outbound Order Push (SAP → MES):</strong> Releasing an order in <code>CO02</code> sends an HTTP <code>POST</code> to your Target MES URL with <code>X-SAP-API-KEY</code>, <code>X-SAP-Client: 100</code>, and <code>X-SAP-Signature</code>.</p>
                      <p><strong>2. Pull Released Orders:</strong> <code>GET {API_BASE}/ext/orders/released</code> (Header: <code>X-SAP-API-KEY: {sm59.apiKey}</code>)</p>
                      <p><strong>3. Acknowledge Order Receipt (MES → SAP):</strong> <code>POST {API_BASE}/ext/acknowledgments</code> with <code>{`{"ManufacturingOrder": "000100045001", "MesWorkOrderId": "MES-WO-101", "Status": "RECEIVED_BY_MES", "Remarks": "Queued on Line 1"}`}</code></p>
                      <p><strong>4. Send Work Report / Confirmation (MES → SAP):</strong> <code>POST {API_BASE}/ext/confirmations</code> with <code>{`{"ManufacturingOrder": "000100045001", "OrderOperation": "0010", "WorkCenter": "WC-STATOR-01", "ConfirmationYieldQuantity": 10, "ConfirmationScrapQuantity": 0, "MachineHours": 1.5, "OperatorId": "OP-12", "Remarks": "Batch OK"}`}</code></p>
                    </div>
                  </div>
                </div>
              )}

              {/* SU01 / SM20: USERS & AUDIT LOG */}
              {tcode === "SU01" && (
                <div>
                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">SU01 — SAP Users &amp; Authorization Objects</div>
                    <table className="alv-table">
                      <thead><tr><th>User</th><th>Full Name</th><th>Role</th><th>Auth Objects</th><th>Status</th><th>Action</th></tr></thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u.username}>
                            <td><strong>{u.username}</strong></td>
                            <td>{u.fullName}</td>
                            <td><code>{u.role}</code></td>
                            <td style={{ fontSize: 11 }}>{u.authObjects}</td>
                            <td>{u.locked ? <span className="sap-badge badge-crtd">LOCKED</span> : <span className="sap-badge badge-cnf">ACTIVE</span>}</td>
                            <td>
                              {u.username !== session.username && (
                                <button className="sapgui-btn" onClick={() => handleToggleLock(u.username, u.locked)}>
                                  {u.locked ? "Unlock" : "Lock"}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="sapgui-groupbox">
                    <div className="sapgui-groupbox-title">SM20 — Security Audit Log (Recent 50 Events)</div>
                    <table className="alv-table">
                      <thead><tr><th>Time</th><th>User / System</th><th>T-Code / API</th><th>Auth Object</th><th>Outcome</th><th>Detail</th></tr></thead>
                      <tbody>
                        {auditLogs.map((l) => (
                          <tr key={l.id}>
                            <td style={{ fontSize: 11 }}>{new Date(l.createdAt).toLocaleTimeString()}</td>
                            <td><strong>{l.username}</strong></td>
                            <td><code>{l.tcode}</code></td>
                            <td><code>{l.authObject}</code></td>
                            <td>
                              <span className={`sap-badge ${l.outcome.includes("FAIL") || l.outcome === "DENIED" ? "badge-crtd" : "badge-cnf"}`}>
                                {l.outcome}
                              </span>
                            </td>
                            <td>{l.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </main>
          </div>

          <div className="sapgui-statusbar">
            <div className="sb-left">
              <span className={statusMsg.isError ? "sb-led-err" : "sb-led-ok"}>{statusMsg.isError ? "E" : "S"}</span>
              <span>{statusMsg.text}</span>
            </div>
            <div className="sb-right">
              <span>User: {session.username}</span>
              <span>PRD (100)</span>
              <span>DB: Sap_db</span>
            </div>
          </div>
        </div>
    </div>
  );
}
