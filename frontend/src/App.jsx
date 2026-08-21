import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Plus, Upload, Download, Search, X, ChevronDown, ChevronLeft, ChevronRight,
  Linkedin, Mail, Building2, ShieldCheck, UserCog, Headset, LogOut,
  Trash2, Pencil, Check, AlertCircle, Loader2, ExternalLink, Star,
  Users2, BarChart3,
} from "lucide-react";
import { api, setToken, loadToken } from "./api.js";
import { fileToAvatarDataUrl } from "./imageUtils.js";

/* ---------------------------------------------------------------------- */
/*  FONTS + GLOBAL STYLE                                                   */
/* ---------------------------------------------------------------------- */
const FontLoader = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500&display=swap');
    .ql-display { font-family:'Space Grotesk',sans-serif; }
    .ql-body { font-family:'Inter',sans-serif; }
    .ql-mono { font-family:'JetBrains Mono',monospace; }
    * { box-sizing: border-box; }
    ::-webkit-scrollbar { height:8px; width:8px; }
    ::-webkit-scrollbar-thumb { background:#CBD2E0; border-radius:4px; }
    ::-webkit-scrollbar-track { background:transparent; }
    @keyframes ql-spin { to { transform: rotate(360deg); } }
  `}</style>
);

const ROLES = {
  admin: { label: "Admin", color: "#10172A", icon: ShieldCheck },
  client: { label: "Client", color: "#2454FF", icon: Building2 },
  gtm: { label: "GTM Engineer", color: "#7C3AED", icon: UserCog },
  sdr: { label: "SDR", color: "#D97706", icon: Headset },
};

const EMAIL_STATUSES = ["Mail Sent", "Response Received", "Replied"];
const EMAIL_STATUS_COLOR = {
  "Mail Sent": { bg: "#EEF2FF", fg: "#4338CA" },
  "Response Received": { bg: "#FFF7ED", fg: "#C2410C" },
  "Replied": { bg: "#ECFDF5", fg: "#047857" },
};
const LINKEDIN_STATUSES = ["New", "Connection Sent", "Connected", "Messaged", "Replied", "Not Interested"];
const LINKEDIN_STATUS_COLOR = {
  "New": { bg: "#F1F5F9", fg: "#475569" },
  "Connection Sent": { bg: "#EEF2FF", fg: "#4338CA" },
  "Connected": { bg: "#ECFEFF", fg: "#0E7490" },
  "Messaged": { bg: "#FFF7ED", fg: "#C2410C" },
  "Replied": { bg: "#ECFDF5", fg: "#047857" },
  "Not Interested": { bg: "#FEF2F2", fg: "#B91C1C" },
};

/* ---------------------------------------------------------------------- */
/*  CSV HELPERS (client-side parse for bulk upload, client-side export)    */
/* ---------------------------------------------------------------------- */
function parseCSV(text) {
  const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const splitLine = (line) => {
    const out = []; let cur = ""; let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') { if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; } else inQuotes = !inQuotes; }
      else if (c === "," && !inQuotes) { out.push(cur); cur = ""; }
      else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const headers = splitLine(lines[0]).map((h) => h.toLowerCase());
  const rows = lines.slice(1).map(splitLine);
  return { headers, rows };
}
function toCSV(headers, rows) {
  const esc = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [headers.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}
function downloadCSV(filename, headers, rows) {
  const blob = new Blob([toCSV(headers, rows)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ---------------------------------------------------------------------- */
/*  UI PRIMITIVES                                                          */
/* ---------------------------------------------------------------------- */
const Badge = ({ children, bg, fg }) => (
  <span className="ql-body" style={{ background: bg, color: fg, fontSize: 12, fontWeight: 600, padding: "3px 10px", borderRadius: 999, whiteSpace: "nowrap", display: "inline-block", letterSpacing: 0.2 }}>
    {children}
  </span>
);

const Avatar = ({ src, name, size = 28, color = "#2454FF" }) => {
  const initials = (name || "?").trim().split(/\s+/).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("") || "?";
  const common = { width: size, height: size, borderRadius: "50%", flexShrink: 0 };
  if (src) return <img src={src} alt={name || ""} style={{ ...common, objectFit: "cover" }} />;
  return (
    <div className="ql-body" style={{ ...common, background: `${color}22`, color, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.4 }}>
      {initials}
    </div>
  );
};

const Button = ({ children, onClick, variant = "primary", icon: Icon, size = "md", disabled, type = "button", style }) => {
  const base = { display: "inline-flex", alignItems: "center", gap: 6, justifyContent: "center", fontWeight: 600, borderRadius: 8, cursor: disabled ? "not-allowed" : "pointer", border: "1px solid transparent", transition: "all .15s ease", fontSize: size === "sm" ? 13 : 14, padding: size === "sm" ? "6px 10px" : "9px 16px", opacity: disabled ? 0.5 : 1 };
  const variants = {
    primary: { background: "#2454FF", color: "#fff" },
    dark: { background: "#10172A", color: "#fff" },
    outline: { background: "#fff", color: "#10172A", border: "1px solid #DDE2EC" },
    ghost: { background: "transparent", color: "#475569" },
    danger: { background: "#FEF2F2", color: "#B91C1C" },
  };
  return (
    <button type={type} disabled={disabled} onClick={onClick} className="ql-body" style={{ ...base, ...variants[variant], ...style }}
      onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.filter = "brightness(0.95)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.filter = "none"; }}>
      {Icon && <Icon size={15} />}{children}
    </button>
  );
};

const Input = (props) => (
  <input {...props} className="ql-body" style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #DDE2EC", fontSize: 14, outline: "none", background: "#fff", color: "#10172A", ...props.style }} />
);
const Select = ({ children, ...props }) => (
  <select {...props} className="ql-body" style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #DDE2EC", fontSize: 14, outline: "none", background: "#fff", color: "#10172A", ...props.style }}>
    {children}
  </select>
);
const Modal = ({ title, onClose, children, width = 480 }) => (
  <div style={{ position: "fixed", inset: 0, background: "rgba(16,23,42,0.45)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
    <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, width, maxWidth: "100%", maxHeight: "88vh", overflowY: "auto", boxShadow: "0 24px 60px rgba(16,23,42,0.25)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid #EEF1F6" }}>
        <h3 className="ql-display" style={{ margin: 0, fontSize: 17, color: "#10172A" }}>{title}</h3>
        <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#94A3B8" }}><X size={18} /></button>
      </div>
      <div style={{ padding: 20 }}>{children}</div>
    </div>
  </div>
);
const EmptyState = ({ icon: Icon, title, subtitle }) => (
  <div style={{ textAlign: "center", padding: "56px 20px", color: "#94A3B8" }}>
    <Icon size={30} style={{ marginBottom: 10, opacity: 0.6 }} />
    <div className="ql-body" style={{ fontWeight: 600, color: "#475569", fontSize: 14 }}>{title}</div>
    {subtitle && <div className="ql-body" style={{ fontSize: 13, marginTop: 4 }}>{subtitle}</div>}
  </div>
);
const Toast = ({ message, kind = "success", onClose }) => (
  <div style={{ position: "fixed", bottom: 20, right: 20, zIndex: 60, background: kind === "error" ? "#B91C1C" : "#10172A", color: "#fff", padding: "11px 16px", borderRadius: 10, fontSize: 13, fontWeight: 500, boxShadow: "0 12px 30px rgba(0,0,0,0.25)", display: "flex", alignItems: "center", gap: 8 }} className="ql-body">
    {kind === "error" ? <AlertCircle size={15} /> : <Check size={15} />}
    {message}
    <button onClick={onClose} style={{ background: "none", border: "none", color: "#fff", opacity: 0.6, cursor: "pointer", marginLeft: 6 }}><X size={13} /></button>
  </div>
);

const StarButton = ({ active, onClick, title }) => (
  <button
    onClick={onClick}
    title={title || (active ? "Remove from priority" : "Save to priority")}
    style={{ background: "none", border: "none", cursor: "pointer", color: active ? "#D97706" : "#CBD2E0", display: "inline-flex" }}
  >
    <Star size={16} fill={active ? "#D97706" : "none"} />
  </button>
);

function Pagination({ page, totalPages, total, pageSize, onPage }) {
  if (total === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 4px", flexWrap: "wrap", gap: 10 }}>
      <span className="ql-body" style={{ fontSize: 12.5, color: "#94A3B8" }}>
        Showing <b style={{ color: "#475569" }}>{start}–{end}</b> of <b style={{ color: "#475569" }}>{total}</b>
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button onClick={() => onPage(page - 1)} disabled={page <= 1} style={{ border: "1px solid #E2E6F0", background: "#fff", borderRadius: 8, padding: "5px 8px", cursor: page <= 1 ? "not-allowed" : "pointer", opacity: page <= 1 ? 0.4 : 1 }}>
          <ChevronLeft size={14} />
        </button>
        <span className="ql-body" style={{ fontSize: 12.5, color: "#475569", padding: "0 6px" }}>Page {page} of {totalPages}</span>
        <button onClick={() => onPage(page + 1)} disabled={page >= totalPages} style={{ border: "1px solid #E2E6F0", background: "#fff", borderRadius: 8, padding: "5px 8px", cursor: page >= totalPages ? "not-allowed" : "pointer", opacity: page >= totalPages ? 0.4 : 1 }}>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  LOGIN SCREEN                                                           */
/* ---------------------------------------------------------------------- */
function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const { token, user } = await api.login(username, password);
      setToken(token);
      onLogin(user);
    } catch (err) {
      setError(err.message || "Incorrect username or password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0B1226", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div style={{ width: 400, maxWidth: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 28 }}>
          <img src="/logo.png" alt="Qlickleads" style={{ height: 64, objectFit: "contain" }} />
        </div>
        <div style={{ background: "#fff", borderRadius: 16, padding: 28, boxShadow: "0 30px 80px rgba(0,0,0,0.35)" }}>
          <h2 className="ql-display" style={{ margin: "0 0 4px", fontSize: 19, color: "#10172A" }}>Sign in</h2>
          <p className="ql-body" style={{ margin: "0 0 20px", fontSize: 13, color: "#94A3B8" }}>Enter your username and password to continue.</p>
          <form onSubmit={submit}>
            <div style={{ marginBottom: 12 }}>
              <label className="ql-body" style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "block", marginBottom: 6 }}>Username or email</label>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. sarah.sdr or you@company.com" autoFocus />
            </div>
            <div style={{ marginBottom: 16 }}>
              <label className="ql-body" style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "block", marginBottom: 6 }}>Password</label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
            {error && <div className="ql-body" style={{ display: "flex", alignItems: "center", gap: 6, color: "#B91C1C", fontSize: 13, marginBottom: 14 }}><AlertCircle size={14} /> {error}</div>}
            <Button type="submit" disabled={loading} style={{ width: "100%", justifyContent: "center" }}>{loading ? "Signing in…" : "Sign in"}</Button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  TOP BAR                                                                */
/* ---------------------------------------------------------------------- */
function TopBar({ currentUser, myClients, activeClientId, setActiveClientId, onLogout, onOpenProfile }) {
  const role = ROLES[currentUser.role];
  const RoleIcon = role.icon;
  const activeClient = myClients.find((c) => c.id === activeClientId);
  return (
    <div style={{ borderLeft: `5px solid ${role.color}`, background: "#fff", borderBottom: "1px solid #EEF1F6" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 24px", flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <img src="/logo.png" alt="Qlickleads" style={{ height: 30, objectFit: "contain" }} />
          <div style={{ width: 1, height: 24, background: "#EEF1F6" }} />
          {myClients.length > 1 ? (
            <div style={{ position: "relative" }}>
              <select value={activeClientId || ""} onChange={(e) => setActiveClientId(e.target.value)} className="ql-display"
                style={{ appearance: "none", fontWeight: 700, fontSize: 16, color: "#10172A", background: "#F5F7FB", border: "1px solid #E2E6F0", borderRadius: 8, padding: "7px 34px 7px 12px", cursor: "pointer" }}>
                {myClients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <ChevronDown size={15} style={{ position: "absolute", right: 10, top: 10, pointerEvents: "none", color: "#94A3B8" }} />
            </div>
          ) : activeClient ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Avatar src={activeClient.avatarUrl} name={activeClient.name} size={26} color="#2454FF" />
              <span className="ql-display" style={{ fontWeight: 700, fontSize: 17, color: "#10172A" }}>{activeClient.name}</span>
            </div>
          ) : (
            <span className="ql-display" style={{ fontWeight: 700, fontSize: 17, color: "#10172A" }}>
              {currentUser.role === "admin" ? "Admin Console" : "No client assigned"}
            </span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Badge bg={`${role.color}18`} fg={role.color}><span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><RoleIcon size={12} /> {role.label}</span></Badge>
          <button onClick={onOpenProfile} className="ql-body"
            style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", cursor: "pointer", padding: "4px 6px", borderRadius: 999 }}
            title="Edit your profile">
            <Avatar src={currentUser.avatarUrl} name={currentUser.name} size={26} color={role.color} />
            <span style={{ fontSize: 13, color: "#475569", fontWeight: 600 }}>{currentUser.name}</span>
          </button>
          <Button variant="ghost" size="sm" icon={LogOut} onClick={onLogout}>Log out</Button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  PROFILE MODAL -- avatar + name + password, in the requested Chrome-   */
/*  profile-picker style (dark card, big circular photo, edit overlay).   */
/* ---------------------------------------------------------------------- */
function ProfileModal({ currentUser, onClose, onSaved, notify }) {
  const [name, setName] = useState(currentUser.name);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl || null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const handlePhoto = async (file) => {
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      setAvatarUrl(dataUrl);
    } catch (e) {
      notify(e.message, "error");
    }
  };

  const save = async () => {
    if (newPassword && newPassword !== confirmPassword) { notify("New passwords don't match.", "error"); return; }
    if (newPassword && newPassword.length < 6) { notify("New password must be at least 6 characters.", "error"); return; }
    setSaving(true);
    try {
      const { user } = await api.profile.updateMe({
        name, avatarUrl,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      onSaved(user);
      notify("Profile updated.");
      onClose();
    } catch (e) {
      notify(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(11,18,38,0.7)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#181C27", borderRadius: 20, width: 400, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 30px 80px rgba(0,0,0,0.5)", padding: "28px 26px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <span className="ql-display" style={{ color: "#fff", fontSize: 15, fontWeight: 700 }}>Your profile</span>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#8891A8" }}><X size={18} /></button>
        </div>
        <p className="ql-body" style={{ color: "#8891A8", fontSize: 12.5, margin: "2px 0 22px" }}>Update your photo and name — everyone on your assigned client accounts will see this.</p>

        <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
          <div style={{ position: "relative", width: 104, height: 104 }}>
            <Avatar src={avatarUrl} name={name} size={104} color="#7C9CFF" />
            <button onClick={() => fileRef.current?.click()} title="Change photo"
              style={{ position: "absolute", bottom: 0, right: 0, width: 32, height: 32, borderRadius: "50%", background: "#2454FF", border: "3px solid #181C27", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff" }}>
              <Pencil size={13} />
            </button>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handlePhoto(e.target.files[0])} />
          </div>
        </div>

        <label className="ql-body" style={{ fontSize: 11.5, fontWeight: 600, color: "#8891A8", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 }}>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} className="ql-body"
          style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #2D3345", background: "#0F1320", color: "#fff", fontSize: 14, outline: "none", marginBottom: 14 }} />

        <label className="ql-body" style={{ fontSize: 11.5, fontWeight: 600, color: "#8891A8", display: "block", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 }}>Username</label>
        <div className="ql-body" style={{ fontSize: 13.5, color: "#5B6785", padding: "10px 12px", background: "#0F1320", borderRadius: 8, marginBottom: 18 }}>{currentUser.username}</div>

        <div style={{ borderTop: "1px solid #2D3345", paddingTop: 16, marginBottom: 4 }}>
          <span className="ql-body" style={{ fontSize: 11.5, fontWeight: 600, color: "#8891A8", textTransform: "uppercase", letterSpacing: 0.4 }}>Change password (optional)</span>
        </div>
        <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
          <input type="password" placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="ql-body"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #2D3345", background: "#0F1320", color: "#fff", fontSize: 14, outline: "none" }} />
          <input type="password" placeholder="New password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="ql-body"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #2D3345", background: "#0F1320", color: "#fff", fontSize: 14, outline: "none" }} />
          <input type="password" placeholder="Confirm new password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="ql-body"
            style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #2D3345", background: "#0F1320", color: "#fff", fontSize: 14, outline: "none" }} />
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 22 }}>
          <Button variant="ghost" onClick={onClose} style={{ color: "#8891A8" }}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  BULK UPLOAD MODAL                                                      */
/* ---------------------------------------------------------------------- */
function BulkUploadModal({ type, onClose, onImport }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const template = type === "linkedin"
    ? "name,title,company,linkedin url,status,notes\nJohn Doe,VP Sales,Acme Inc,https://linkedin.com/in/johndoe,New,Met at conference"
    : "name,contact,company,status\nJane Smith,jane@acme.com,Acme Inc,Mail Sent";

  const handleFile = (f) => {
    if (!f) return;
    setFileName(f.name);
    const reader = new FileReader();
    reader.onload = (e) => setText(e.target.result);
    reader.readAsText(f);
  };

  const doImport = async () => {
    if (!text.trim()) return;
    const { headers, rows } = parseCSV(text);
    const idx = (names) => names.map((n) => headers.indexOf(n)).find((i) => i !== -1);
    let records = [];
    if (type === "linkedin") {
      const iName = idx(["name", "full name"]), iTitle = idx(["title", "job title"]), iCompany = idx(["company", "company name"]),
        iUrl = idx(["linkedin url", "linkedin", "url", "profile url"]), iStatus = idx(["status"]), iNotes = idx(["notes", "note"]);
      records = rows.map((r) => ({
        name: iName != null ? r[iName] || "" : "",
        title: iTitle != null ? r[iTitle] || "" : "",
        company: iCompany != null ? r[iCompany] || "" : "",
        linkedinUrl: iUrl != null ? r[iUrl] || "" : "",
        status: (iStatus != null && LINKEDIN_STATUSES.includes(r[iStatus])) ? r[iStatus] : "New",
        notes: iNotes != null ? r[iNotes] || "" : "",
      }));
    } else {
      const iName = idx(["name", "full name"]), iContact = idx(["contact", "email"]), iCompany = idx(["company", "company name"]), iStatus = idx(["status"]);
      records = rows.map((r) => ({
        name: iName != null ? r[iName] || "" : "",
        contact: iContact != null ? r[iContact] || "" : "",
        company: iCompany != null ? r[iCompany] || "" : "",
        status: (iStatus != null && EMAIL_STATUSES.includes(r[iStatus])) ? r[iStatus] : "Mail Sent",
      }));
    }
    setBusy(true);
    await onImport(records);
    setBusy(false);
  };

  return (
    <Modal title={`Bulk upload — ${type === "linkedin" ? "LinkedIn leads" : "Email leads"}`} onClose={onClose} width={560}>
      <p className="ql-body" style={{ fontSize: 13, color: "#64748B", marginTop: 0 }}>Upload a CSV file or paste CSV data below. First row must be a header row.</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Button variant="outline" size="sm" icon={Upload} onClick={() => fileRef.current?.click()}>Choose CSV file</Button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />
        {fileName && <span className="ql-body" style={{ fontSize: 12, color: "#475569", alignSelf: "center" }}>{fileName}</span>}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={template} className="ql-mono" rows={8}
        style={{ width: "100%", padding: 12, borderRadius: 8, border: "1px solid #DDE2EC", fontSize: 12.5, resize: "vertical", outline: "none" }} />
      <div className="ql-body" style={{ fontSize: 12, color: "#94A3B8", marginTop: 8 }}>
        Expected columns: {type === "linkedin" ? "name, title, company, linkedin url, status, notes" : "name, contact, company, status"}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button icon={Upload} onClick={doImport} disabled={!text.trim() || busy}>{busy ? "Importing…" : "Import leads"}</Button>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/*  LEAD TABLE (shared by LinkedIn + Email, columns differ)                */
/* ---------------------------------------------------------------------- */
function useLeadPage(type, clientId) {
  const [state, setState] = useState({ data: [], total: 0, page: 1, pageSize: 15, totalPages: 1, loading: true });
  const [search, setSearch] = useState("");

  const load = useCallback(async (page = 1, searchOverride) => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await api.leads.list(type, { clientId, page, pageSize: 15, search: searchOverride ?? search });
      setState({ ...res, loading: false });
    } catch (e) {
      setState((s) => ({ ...s, loading: false }));
    }
  }, [type, clientId, search]);

  useEffect(() => { load(1); }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, search, setSearch, load };
}

function LinkedInTab({ clientId, notify }) {
  const { data: leads, total, page, pageSize, totalPages, loading, search, setSearch, load } = useLeadPage("linkedin", clientId);
  const [showAdd, setShowAdd] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [form, setForm] = useState({ name: "", title: "", company: "", linkedinUrl: "", status: "New", notes: "" });
  const searchTimer = useRef(null);

  const onSearchChange = (v) => {
    setSearch(v);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => load(1, v), 300);
  };

  const addLead = async () => {
    if (!form.name.trim()) { notify("Name is required.", "error"); return; }
    try {
      await api.leads.create("linkedin", { clientId, ...form });
      setForm({ name: "", title: "", company: "", linkedinUrl: "", status: "New", notes: "" });
      setShowAdd(false);
      await load(1); // newest-first page, so a fresh add always surfaces on page 1
      notify("Lead added.");
    } catch (e) { notify(e.message, "error"); }
  };

  const updateStatus = async (id, status) => {
    await api.leads.updateStatus("linkedin", id, status);
    load(page);
  };
  const togglePriority = async (id, next) => {
    try { await api.leads.setPriority("linkedin", id, next); load(page); notify(next ? "Saved to Priority." : "Removed from Priority."); }
    catch (e) { notify(e.message, "error"); }
  };
  const removeLead = async (id) => {
    await api.leads.remove("linkedin", id);
    load(leads.length === 1 && page > 1 ? page - 1 : page);
  };

  const exportCSV = async () => {
    const { data } = await api.leads.export("linkedin", clientId);
    downloadCSV(`linkedin-leads-${clientId}.csv`, ["Name", "Title", "Company", "LinkedIn URL", "Status", "Notes"],
      data.map((l) => [l.name, l.title, l.company, l.linkedin_url, l.status, l.notes]));
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div style={{ position: "relative", width: 260, maxWidth: "100%" }}>
          <Search size={15} style={{ position: "absolute", left: 10, top: 10, color: "#94A3B8" }} />
          <Input placeholder="Search leads..." value={search} onChange={(e) => onSearchChange(e.target.value)} style={{ paddingLeft: 32 }} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="outline" icon={Download} size="sm" onClick={exportCSV} disabled={!total}>Export</Button>
          <Button variant="outline" icon={Upload} size="sm" onClick={() => setShowBulk(true)}>Bulk upload</Button>
          <Button icon={Plus} size="sm" onClick={() => setShowAdd(true)}>Add lead</Button>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 60, textAlign: "center", color: "#94A3B8" }}><Loader2 size={20} style={{ animation: "ql-spin 1s linear infinite" }} /></div>
      ) : leads.length === 0 ? (
        <EmptyState icon={Linkedin} title="No LinkedIn leads yet" subtitle="Add a lead manually or bulk upload a CSV to get started." />
      ) : (
        <>
          <div style={{ overflowX: "auto", border: "1px solid #EEF1F6", borderRadius: 12 }}>
            <table className="ql-body" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8F9FC", textAlign: "left" }}>
                  {["", "Name", "Title", "Company", "Profile", "Status", "Notes", ""].map((h) => (
                    <th key={h} style={{ padding: "10px 14px", color: "#64748B", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id} style={{ borderTop: "1px solid #F1F3F9" }}>
                    <td style={{ padding: "10px 6px 10px 14px" }}>
                      <StarButton active={!!l.is_priority} onClick={() => togglePriority(l.id, !l.is_priority)} />
                    </td>
                    <td style={{ padding: "10px 14px", fontWeight: 600, color: "#10172A" }}>{l.name}</td>
                    <td style={{ padding: "10px 14px", color: "#475569" }}>{l.title}</td>
                    <td style={{ padding: "10px 14px", color: "#475569" }}>{l.company}</td>
                    <td style={{ padding: "10px 14px" }}>
                      {l.linkedin_url ? <a href={l.linkedin_url} target="_blank" rel="noreferrer" style={{ color: "#2454FF", display: "inline-flex", alignItems: "center", gap: 4 }}>View <ExternalLink size={12} /></a> : <span style={{ color: "#CBD2E0" }}>—</span>}
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      <select value={l.status} onChange={(e) => updateStatus(l.id, e.target.value)}
                        style={{ border: "none", borderRadius: 999, fontSize: 12, fontWeight: 600, padding: "4px 10px", cursor: "pointer", background: LINKEDIN_STATUS_COLOR[l.status]?.bg || "#F1F5F9", color: LINKEDIN_STATUS_COLOR[l.status]?.fg || "#475569" }}>
                        {LINKEDIN_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: "10px 14px", color: "#64748B", maxWidth: 220 }}>{l.notes}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <button onClick={() => removeLead(l.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#CBD2E0" }} title="Remove"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPage={(p) => load(p)} />
        </>
      )}

      {showAdd && (
        <Modal title="Add LinkedIn lead" onClose={() => setShowAdd(false)}>
          <div style={{ display: "grid", gap: 10 }}>
            <Input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Job title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <Input placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <Input placeholder="LinkedIn profile URL" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{LINKEDIN_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
            <textarea placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={3} className="ql-body" style={{ padding: 10, borderRadius: 8, border: "1px solid #DDE2EC", fontSize: 14, resize: "vertical" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button icon={Plus} onClick={addLead}>Add lead</Button>
          </div>
        </Modal>
      )}

      {showBulk && (
        <BulkUploadModal type="linkedin" onClose={() => setShowBulk(false)}
          onImport={async (records) => {
            try {
              const { imported } = await api.leads.bulkCreate("linkedin", clientId, records);
              setShowBulk(false);
              await load(1);
              notify(`${imported} lead(s) imported.`);
            } catch (e) { notify(e.message, "error"); }
          }} />
      )}
    </div>
  );
}

function EmailTab({ clientId, notify }) {
  const { data: leads, total, page, pageSize, totalPages, loading, search, setSearch, load } = useLeadPage("email", clientId);
  const [showAdd, setShowAdd] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "", company: "", status: "Mail Sent" });
  const searchTimer = useRef(null);

  const onSearchChange = (v) => {
    setSearch(v);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => load(1, v), 300);
  };

  const addLead = async () => {
    if (!form.name.trim()) { notify("Name is required.", "error"); return; }
    try {
      await api.leads.create("email", { clientId, ...form });
      setForm({ name: "", contact: "", company: "", status: "Mail Sent" });
      setShowAdd(false);
      await load(1);
      notify("Lead added.");
    } catch (e) { notify(e.message, "error"); }
  };

  const updateStatus = async (id, status) => { await api.leads.updateStatus("email", id, status); load(page); };
  const togglePriority = async (id, next) => {
    try { await api.leads.setPriority("email", id, next); load(page); notify(next ? "Saved to Priority." : "Removed from Priority."); }
    catch (e) { notify(e.message, "error"); }
  };
  const removeLead = async (id) => { await api.leads.remove("email", id); load(leads.length === 1 && page > 1 ? page - 1 : page); };

  const exportCSV = async () => {
    const { data } = await api.leads.export("email", clientId);
    downloadCSV(`email-leads-${clientId}.csv`, ["Name", "Contact", "Company", "Status"], data.map((l) => [l.name, l.contact, l.company, l.status]));
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        <div style={{ position: "relative", width: 260, maxWidth: "100%" }}>
          <Search size={15} style={{ position: "absolute", left: 10, top: 10, color: "#94A3B8" }} />
          <Input placeholder="Search leads..." value={search} onChange={(e) => onSearchChange(e.target.value)} style={{ paddingLeft: 32 }} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant="outline" icon={Download} size="sm" onClick={exportCSV} disabled={!total}>Export</Button>
          <Button variant="outline" icon={Upload} size="sm" onClick={() => setShowBulk(true)}>Bulk upload</Button>
          <Button icon={Plus} size="sm" onClick={() => setShowAdd(true)}>Add lead</Button>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 60, textAlign: "center", color: "#94A3B8" }}><Loader2 size={20} style={{ animation: "ql-spin 1s linear infinite" }} /></div>
      ) : leads.length === 0 ? (
        <EmptyState icon={Mail} title="No email leads yet" subtitle="Add a lead manually or bulk upload a CSV to get started." />
      ) : (
        <>
          <div style={{ overflowX: "auto", border: "1px solid #EEF1F6", borderRadius: 12 }}>
            <table className="ql-body" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8F9FC", textAlign: "left" }}>
                  {["", "Name", "Contact", "Company", "Status", ""].map((h) => (
                    <th key={h} style={{ padding: "10px 14px", color: "#64748B", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((l) => (
                  <tr key={l.id} style={{ borderTop: "1px solid #F1F3F9" }}>
                    <td style={{ padding: "10px 6px 10px 14px" }}>
                      <StarButton active={!!l.is_priority} onClick={() => togglePriority(l.id, !l.is_priority)} />
                    </td>
                    <td style={{ padding: "10px 14px", fontWeight: 600, color: "#10172A" }}>{l.name}</td>
                    <td style={{ padding: "10px 14px", color: "#475569" }}>{l.contact}</td>
                    <td style={{ padding: "10px 14px", color: "#475569" }}>{l.company}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <select value={l.status} onChange={(e) => updateStatus(l.id, e.target.value)}
                        style={{ border: "none", borderRadius: 999, fontSize: 12, fontWeight: 600, padding: "4px 10px", cursor: "pointer", background: EMAIL_STATUS_COLOR[l.status]?.bg, color: EMAIL_STATUS_COLOR[l.status]?.fg }}>
                        {EMAIL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: "10px 14px" }}>
                      <button onClick={() => removeLead(l.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#CBD2E0" }} title="Remove"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPage={(p) => load(p)} />
        </>
      )}

      {showAdd && (
        <Modal title="Add email lead" onClose={() => setShowAdd(false)}>
          <div style={{ display: "grid", gap: 10 }}>
            <Input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Contact (email)" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
            <Input placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{EMAIL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button icon={Plus} onClick={addLead}>Add lead</Button>
          </div>
        </Modal>
      )}

      {showBulk && (
        <BulkUploadModal type="email" onClose={() => setShowBulk(false)}
          onImport={async (records) => {
            try {
              const { imported } = await api.leads.bulkCreate("email", clientId, records);
              setShowBulk(false);
              await load(1);
              notify(`${imported} lead(s) imported.`);
            } catch (e) { notify(e.message, "error"); }
          }} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  PRIORITY TAB -- combined LinkedIn + Email feed, visible to everyone    */
/*  (Client / GTM / SDR) with access to this client, whoever saved it.     */
/* ---------------------------------------------------------------------- */
function formatWhen(iso) {
  if (!iso) return "";
  const d = new Date(iso.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function PriorityTab({ clientId, notify }) {
  const [state, setState] = useState({ data: [], total: 0, page: 1, pageSize: 15, totalPages: 1, loading: true });

  const load = useCallback(async (page = 1) => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await api.leads.priorityFeed({ clientId, page, pageSize: 15 });
      setState({ ...res, loading: false });
    } catch (e) {
      setState((s) => ({ ...s, loading: false }));
    }
  }, [clientId]);

  useEffect(() => { load(1); }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: rows, total, page, pageSize, totalPages, loading } = state;

  const unstar = async (row) => {
    try {
      await api.leads.setPriority(row.lead_type, row.id, false);
      await load(rows.length === 1 && page > 1 ? page - 1 : page);
      notify("Removed from Priority.");
    } catch (e) { notify(e.message, "error"); }
  };

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <p className="ql-body" style={{ fontSize: 13, color: "#64748B", margin: 0 }}>
          Leads saved here by the client, GTM engineer, or SDR on this account — everyone sees the same list, newest saves first.
        </p>
      </div>

      {loading ? (
        <div style={{ padding: 60, textAlign: "center", color: "#94A3B8" }}><Loader2 size={20} style={{ animation: "ql-spin 1s linear infinite" }} /></div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Star} title="No priority leads yet" subtitle="Star a lead on the LinkedIn or Email tab to pin it here for everyone on this account." />
      ) : (
        <>
          <div style={{ overflowX: "auto", border: "1px solid #EEF1F6", borderRadius: 12 }}>
            <table className="ql-body" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8F9FC", textAlign: "left" }}>
                  {["", "Source", "Name", "Company / Contact", "Status", "Saved by", "Saved", ""].map((h) => (
                    <th key={h} style={{ padding: "10px 14px", color: "#64748B", fontWeight: 600, fontSize: 12, textTransform: "uppercase", letterSpacing: 0.4 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.lead_type}-${r.id}`} style={{ borderTop: "1px solid #F1F3F9" }}>
                    <td style={{ padding: "10px 6px 10px 14px" }}><StarButton active onClick={() => unstar(r)} title="Remove from priority" /></td>
                    <td style={{ padding: "10px 14px" }}>
                      {r.lead_type === "linkedin" ? (
                        <Badge bg="#EEF2FF" fg="#4338CA"><span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Linkedin size={11} /> LinkedIn</span></Badge>
                      ) : (
                        <Badge bg="#ECFDF5" fg="#047857"><span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Mail size={11} /> Email</span></Badge>
                      )}
                    </td>
                    <td style={{ padding: "10px 14px", fontWeight: 600, color: "#10172A" }}>
                      {r.lead_type === "linkedin" && r.linkedin_url ? (
                        <a href={r.linkedin_url} target="_blank" rel="noreferrer" style={{ color: "#10172A", textDecoration: "none" }}>{r.name} <ExternalLink size={11} style={{ verticalAlign: -1 }} /></a>
                      ) : r.name}
                    </td>
                    <td style={{ padding: "10px 14px", color: "#475569" }}>{r.lead_type === "linkedin" ? r.company : (r.contact || r.company)}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <Badge bg={(r.lead_type === "linkedin" ? LINKEDIN_STATUS_COLOR : EMAIL_STATUS_COLOR)[r.status]?.bg || "#F1F5F9"} fg={(r.lead_type === "linkedin" ? LINKEDIN_STATUS_COLOR : EMAIL_STATUS_COLOR)[r.status]?.fg || "#475569"}>{r.status}</Badge>
                    </td>
                    <td style={{ padding: "10px 14px", color: "#475569" }}>{r.priority_by_name || "—"}</td>
                    <td style={{ padding: "10px 14px", color: "#94A3B8", fontSize: 12.5 }}>{formatWhen(r.priority_at)}</td>
                    <td style={{ padding: "10px 14px" }} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPage={(p) => load(p)} />
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  WORKSPACE                                                              */
/* ---------------------------------------------------------------------- */
function Workspace({ currentUser, myClients, activeClientId, setActiveClientId, onLogout, onOpenProfile, notify }) {
  const [tab, setTab] = useState("linkedin");
  const activeClient = myClients.find((c) => c.id === activeClientId);

  return (
    <div style={{ minHeight: "100vh", background: "#F7F8FB" }}>
      <TopBar currentUser={currentUser} myClients={myClients} activeClientId={activeClientId} setActiveClientId={setActiveClientId} onLogout={onLogout} onOpenProfile={onOpenProfile} />
      <div style={{ maxWidth: 1120, margin: "0 auto", padding: "24px 20px 60px" }}>
        {!activeClient ? (
          <EmptyState icon={Building2} title="No client assigned yet" subtitle="Ask your admin to assign a client to your account." />
        ) : (
          <>
            <div style={{ display: "flex", gap: 4, borderBottom: "1px solid #E7EAF2", marginBottom: 20 }}>
              {[
                { key: "linkedin", label: "LinkedIn", icon: Linkedin },
                { key: "email", label: "Email", icon: Mail },
                { key: "priority", label: "Priority", icon: Star },
              ].map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)} className="ql-body"
                  style={{ display: "flex", alignItems: "center", gap: 6, padding: "10px 16px", background: "none", border: "none", cursor: "pointer", fontSize: 14, fontWeight: 600, color: tab === t.key ? "#10172A" : "#94A3B8", borderBottom: tab === t.key ? "2px solid #2454FF" : "2px solid transparent", marginBottom: -1 }}>
                  <t.icon size={15} /> {t.label}
                </button>
              ))}
            </div>
            {tab === "linkedin" && <LinkedInTab clientId={activeClient.id} notify={notify} />}
            {tab === "email" && <EmailTab clientId={activeClient.id} notify={notify} />}
            {tab === "priority" && <PriorityTab clientId={activeClient.id} notify={notify} />}
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  ANALYTICS -- per-client lead totals + status breakdown for admin       */
/* ---------------------------------------------------------------------- */
function StatusBar({ byStatus, colorMap, total }) {
  const entries = Object.entries(byStatus || {}).filter(([, n]) => n > 0);
  if (!total) return <div className="ql-body" style={{ fontSize: 12, color: "#CBD2E0" }}>No leads yet</div>;
  return (
    <div>
      <div style={{ display: "flex", height: 8, borderRadius: 999, overflow: "hidden", background: "#F1F5F9", marginBottom: 6 }}>
        {entries.map(([status, n]) => (
          <div key={status} title={`${status}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: colorMap[status]?.fg || "#94A3B8" }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {entries.map(([status, n]) => (
          <span key={status} className="ql-body" style={{ fontSize: 11.5, color: "#64748B", display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: colorMap[status]?.fg || "#94A3B8", display: "inline-block" }} />
            {status} <b style={{ color: "#475569" }}>{n}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

function AnalyticsView() {
  const [rows, setRows] = useState(null);

  useEffect(() => { (async () => { const { data } = await api.analytics.clients(); setRows(data); })(); }, []);

  if (rows === null) return <div style={{ padding: 60, textAlign: "center", color: "#94A3B8" }}><Loader2 size={20} style={{ animation: "ql-spin 1s linear infinite" }} /></div>;
  if (rows.length === 0) return <EmptyState icon={Building2} title="No clients yet" subtitle="Add a client to start seeing lead analytics here." />;

  const grandTotal = rows.reduce((a, r) => a + r.total, 0);
  const grandPriority = rows.reduce((a, r) => a + r.priorityTotal, 0);
  const grandRecent = rows.reduce((a, r) => a + r.addedLast7Days, 0);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 18 }}>
        {[
          { label: "Total leads", value: grandTotal, color: "#2454FF" },
          { label: "Priority leads", value: grandPriority, color: "#D97706" },
          { label: "Added last 7 days", value: grandRecent, color: "#047857" },
          { label: "Clients", value: rows.length, color: "#7C3AED" },
        ].map((s) => (
          <div key={s.label} style={{ background: "#fff", border: "1px solid #EEF1F6", borderRadius: 12, padding: "14px 16px" }}>
            <div className="ql-display" style={{ fontSize: 26, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div className="ql-body" style={{ fontSize: 12, color: "#94A3B8", fontWeight: 600 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gap: 14 }}>
        {rows.map((r) => (
          <div key={r.clientId} style={{ background: "#fff", border: "1px solid #EEF1F6", borderRadius: 14, padding: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Avatar src={r.avatarUrl} name={r.clientName} size={34} color="#2454FF" />
                <div>
                  <div className="ql-display" style={{ fontWeight: 700, fontSize: 15, color: "#10172A" }}>{r.clientName}</div>
                  <div className="ql-body" style={{ fontSize: 12, color: "#94A3B8" }}>{r.total} total lead{r.total === 1 ? "" : "s"} · {r.addedLast7Days} added this week</div>
                </div>
              </div>
              {r.priorityTotal > 0 && <Badge bg="#FFF7ED" fg="#D97706"><span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Star size={11} fill="#D97706" /> {r.priorityTotal} priority</span></Badge>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
              <div>
                <div className="ql-body" style={{ fontSize: 12, fontWeight: 700, color: "#4338CA", marginBottom: 8, display: "flex", alignItems: "center", gap: 5 }}><Linkedin size={12} /> LinkedIn — {r.linkedinTotal}</div>
                <StatusBar byStatus={r.linkedinByStatus} colorMap={LINKEDIN_STATUS_COLOR} total={r.linkedinTotal} />
              </div>
              <div>
                <div className="ql-body" style={{ fontSize: 12, fontWeight: 700, color: "#047857", marginBottom: 8, display: "flex", alignItems: "center", gap: 5 }}><Mail size={12} /> Email — {r.emailTotal}</div>
                <StatusBar byStatus={r.emailByStatus} colorMap={EMAIL_STATUS_COLOR} total={r.emailTotal} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  ADMIN CONSOLE                                                          */
/* ---------------------------------------------------------------------- */
function AdminConsole({ currentUser, onLogout, onOpenProfile, notify }) {
  const [adminTab, setAdminTab] = useState("manage");
  const [clients, setClients] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddClient, setShowAddClient] = useState(false);
  const [editClient, setEditClient] = useState(null);
  const [showAddUser, setShowAddUser] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [clientForm, setClientForm] = useState({ name: "", avatarUrl: null });
  const [userForm, setUserForm] = useState({ name: "", username: "", password: "", role: "sdr", clientId: "", clientIds: [] });
  const clientFileRef = useRef(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [c, u] = await Promise.all([api.clients.all(), api.users.all()]);
    setClients(c.clients);
    setUsers(u.users);
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const openAddClient = () => { setClientForm({ name: "", avatarUrl: null }); setEditClient(null); setShowAddClient(true); };
  const openEditClient = (c) => { setClientForm({ name: c.name, avatarUrl: c.avatarUrl || null }); setEditClient(c); setShowAddClient(true); };
  const handleClientPhoto = async (file) => {
    try { setClientForm((f) => ({ ...f, avatarUrl: null })); const dataUrl = await fileToAvatarDataUrl(file); setClientForm((f) => ({ ...f, avatarUrl: dataUrl })); }
    catch (e) { notify(e.message, "error"); }
  };
  const saveClient = async () => {
    if (!clientForm.name.trim()) { notify("Client name is required.", "error"); return; }
    try {
      if (editClient) await api.clients.update(editClient.id, clientForm);
      else await api.clients.create(clientForm);
      setShowAddClient(false); setEditClient(null);
      await refresh();
      notify(editClient ? "Client updated." : "Client added.");
    } catch (e) { notify(e.message, "error"); }
  };
  const removeClient = async (id) => { await api.clients.remove(id); await refresh(); notify("Client removed."); };

  const openAddUser = (role) => { setUserForm({ name: "", username: "", password: "", role, clientId: "", clientIds: [] }); setEditUser(null); setShowAddUser(true); };

  const saveUser = async () => {
    if (!userForm.name.trim() || !userForm.username.trim() || (!editUser && !userForm.password.trim())) {
      notify("Name, username and password are required.", "error"); return;
    }
    try {
      if (editUser) await api.users.update(editUser.id, userForm);
      else await api.users.create(userForm);
      setShowAddUser(false); setEditUser(null);
      await refresh();
      notify(editUser ? "User updated." : "User created.");
    } catch (e) { notify(e.message, "error"); }
  };

  const startEdit = (u) => {
    setUserForm({ name: u.name, username: u.username, password: "", role: u.role, clientId: u.clientId || "", clientIds: u.clientIds || [] });
    setEditUser(u);
    setShowAddUser(true);
  };
  const removeUser = async (id) => { await api.users.remove(id); await refresh(); notify("User removed."); };
  const toggleClientForUser = (cid) => setUserForm((f) => ({ ...f, clientIds: f.clientIds.includes(cid) ? f.clientIds.filter((x) => x !== cid) : [...f.clientIds, cid] }));

  const roleUsers = (role) => users.filter((u) => u.role === role);

  const RoleSection = ({ role }) => {
    const meta = ROLES[role];
    const RoleIcon = meta.icon;
    return (
      <div style={{ background: "#fff", border: "1px solid #EEF1F6", borderRadius: 14, padding: 18, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <RoleIcon size={16} color={meta.color} />
            <span className="ql-display" style={{ fontWeight: 700, fontSize: 15, color: "#10172A" }}>{meta.label}s</span>
            <Badge bg="#F1F5F9" fg="#64748B">{roleUsers(role).length}</Badge>
          </div>
          <Button size="sm" variant="outline" icon={Plus} onClick={() => openAddUser(role)}>Add {meta.label.toLowerCase()}</Button>
        </div>
        {roleUsers(role).length === 0 ? (
          <div className="ql-body" style={{ fontSize: 13, color: "#94A3B8", padding: "10px 0" }}>No {meta.label.toLowerCase()}s yet.</div>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {roleUsers(role).map((u) => (
              <div key={u.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "#F8F9FC", borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar src={u.avatarUrl} name={u.name} size={30} color={meta.color} />
                  <div>
                    <div className="ql-body" style={{ fontWeight: 600, fontSize: 13.5, color: "#10172A" }}>{u.name} <span style={{ color: "#94A3B8", fontWeight: 400 }}>@{u.username}</span></div>
                    <div className="ql-body" style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                      {role === "client" ? (clients.find((c) => c.id === u.clientId)?.name || "No client assigned") : (u.clientNames?.length ? u.clientNames.join(", ") : "No clients assigned")}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button onClick={() => startEdit(u)} style={{ background: "none", border: "none", cursor: "pointer", color: "#94A3B8", padding: 6 }}><Pencil size={14} /></button>
                  <button onClick={() => removeUser(u.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#CBD2E0", padding: 6 }}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ minHeight: "100vh", background: "#F7F8FB" }}>
      <TopBar currentUser={currentUser} myClients={[]} activeClientId={null} setActiveClientId={() => {}} onLogout={onLogout} onOpenProfile={onOpenProfile} />
      <div style={{ maxWidth: 1120, margin: "0 auto", padding: "24px 20px 60px" }}>
        <div style={{ display: "flex", gap: 4, borderBottom: "1px solid #E7EAF2", marginBottom: 20 }}>
          {[{ key: "manage", label: "Team & Clients", icon: Users2 }, { key: "analytics", label: "Analytics", icon: BarChart3 }].map((t) => (
            <button key={t.key} onClick={() => setAdminTab(t.key)} className="ql-body"
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "10px 16px", background: "none", border: "none", cursor: "pointer", fontSize: 14, fontWeight: 600, color: adminTab === t.key ? "#10172A" : "#94A3B8", borderBottom: adminTab === t.key ? "2px solid #2454FF" : "2px solid transparent", marginBottom: -1 }}>
              <t.icon size={15} /> {t.label}
            </button>
          ))}
        </div>

        {adminTab === "analytics" ? (
          <AnalyticsView />
        ) : loading ? (
          <div style={{ padding: 60, textAlign: "center", color: "#94A3B8" }}><Loader2 size={20} style={{ animation: "ql-spin 1s linear infinite" }} /></div>
        ) : (
          <>
            <div style={{ background: "#fff", border: "1px solid #EEF1F6", borderRadius: 14, padding: 18, marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Building2 size={16} color="#2454FF" />
                  <span className="ql-display" style={{ fontWeight: 700, fontSize: 15, color: "#10172A" }}>Clients</span>
                  <Badge bg="#F1F5F9" fg="#64748B">{clients.length}</Badge>
                </div>
                <Button size="sm" icon={Plus} onClick={openAddClient}>Add client</Button>
              </div>
              {clients.length === 0 ? (
                <div className="ql-body" style={{ fontSize: 13, color: "#94A3B8", padding: "10px 0" }}>No clients yet. Add your first client to get started.</div>
              ) : (
                <div style={{ display: "grid", gap: 8 }}>
                  {clients.map((c) => (
                    <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 12px", background: "#F8F9FC", borderRadius: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <Avatar src={c.avatarUrl} name={c.name} size={30} color="#2454FF" />
                        <span className="ql-body" style={{ fontWeight: 600, fontSize: 13.5, color: "#10172A" }}>{c.name}</span>
                      </div>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button onClick={() => openEditClient(c)} style={{ background: "none", border: "none", cursor: "pointer", color: "#94A3B8", padding: 6 }}><Pencil size={14} /></button>
                        <button onClick={() => removeClient(c.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#CBD2E0", padding: 6 }}><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <RoleSection role="client" />
            <RoleSection role="gtm" />
            <RoleSection role="sdr" />
          </>
        )}
      </div>

      {showAddClient && (
        <Modal title={editClient ? "Edit client" : "Add client"} onClose={() => { setShowAddClient(false); setEditClient(null); }} width={400}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}>
            <div style={{ position: "relative", width: 84, height: 84 }}>
              <Avatar src={clientForm.avatarUrl} name={clientForm.name} size={84} color="#2454FF" />
              <button onClick={() => clientFileRef.current?.click()} title="Upload photo"
                style={{ position: "absolute", bottom: -2, right: -2, width: 28, height: 28, borderRadius: "50%", background: "#2454FF", border: "3px solid #fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#fff" }}>
                <Pencil size={11} />
              </button>
              <input ref={clientFileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handleClientPhoto(e.target.files[0])} />
            </div>
          </div>
          <Input placeholder="Client name" value={clientForm.name} onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })} autoFocus />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <Button variant="outline" onClick={() => { setShowAddClient(false); setEditClient(null); }}>Cancel</Button>
            <Button icon={editClient ? Check : Plus} onClick={saveClient}>{editClient ? "Save changes" : "Add client"}</Button>
          </div>
        </Modal>
      )}

      {showAddUser && (
        <Modal title={editUser ? "Edit user" : `Add ${ROLES[userForm.role].label.toLowerCase()}`} onClose={() => { setShowAddUser(false); setEditUser(null); }}>
          <div style={{ display: "grid", gap: 10 }}>
            <Input placeholder="Full name" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
            <Input placeholder="Username" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} />
            <Input placeholder={editUser ? "New password (leave blank to keep current)" : "Password"} value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
            <Select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value, clientId: "", clientIds: [] })} disabled={!!editUser}>
              <option value="sdr">SDR</option><option value="gtm">GTM Engineer</option><option value="client">Client</option>
            </Select>
            {userForm.role === "client" ? (
              <div>
                <label className="ql-body" style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "block", marginBottom: 6 }}>Client</label>
                <Select value={userForm.clientId} onChange={(e) => setUserForm({ ...userForm, clientId: e.target.value })}>
                  <option value="">Select a client…</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </div>
            ) : (
              <div>
                <label className="ql-body" style={{ fontSize: 12, fontWeight: 600, color: "#475569", display: "block", marginBottom: 6 }}>Assigned clients</label>
                {clients.length === 0 ? <div className="ql-body" style={{ fontSize: 12.5, color: "#94A3B8" }}>Add a client first.</div> : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {clients.map((c) => {
                      const active = userForm.clientIds.includes(c.id);
                      return (
                        <button key={c.id} type="button" onClick={() => toggleClientForUser(c.id)} className="ql-body"
                          style={{ border: active ? "1px solid #2454FF" : "1px solid #E2E6F0", background: active ? "#EEF2FF" : "#fff", color: active ? "#2454FF" : "#475569", borderRadius: 999, padding: "5px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
            <Button variant="outline" onClick={() => { setShowAddUser(false); setEditUser(null); }}>Cancel</Button>
            <Button icon={editUser ? Check : Plus} onClick={saveUser}>{editUser ? "Save changes" : "Create user"}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/*  ROOT APP                                                               */
/* ---------------------------------------------------------------------- */
export default function App() {
  const [booting, setBooting] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [myClients, setMyClients] = useState([]);
  const [activeClientId, setActiveClientId] = useState(null);
  const [toast, setToast] = useState(null);
  const [showProfile, setShowProfile] = useState(false);

  const notify = useCallback((message, kind = "success") => {
    setToast({ message, kind });
    setTimeout(() => setToast(null), 3200);
  }, []);

  // Try to resume a session from a stored token on first load.
  useEffect(() => {
    (async () => {
      const token = loadToken();
      if (token) {
        try {
          const { user } = await api.me();
          setCurrentUser(user);
        } catch (e) {
          setToken(null);
        }
      }
      setBooting(false);
    })();
  }, []);

  useEffect(() => {
    if (!currentUser || currentUser.role === "admin") return;
    (async () => {
      const { clients } = await api.clients.mine();
      setMyClients(clients);
      setActiveClientId(clients[0]?.id || null);
    })();
  }, [currentUser]);

  const handleLogin = (user) => setCurrentUser(user);
  const handleLogout = () => { setToken(null); setCurrentUser(null); setMyClients([]); setActiveClientId(null); };
  const handleProfileSaved = (updated) => setCurrentUser((prev) => ({ ...prev, ...updated }));

  if (booting) {
    return (
      <div style={{ minHeight: "100vh", background: "#0B1226", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Loader2 size={22} color="#fff" style={{ animation: "ql-spin 1s linear infinite" }} />
        <FontLoader />
      </div>
    );
  }

  return (
    <div className="ql-body" style={{ minHeight: "100vh" }}>
      <FontLoader />
      {!currentUser ? (
        <LoginScreen onLogin={handleLogin} />
      ) : currentUser.role === "admin" ? (
        <AdminConsole currentUser={currentUser} onLogout={handleLogout} onOpenProfile={() => setShowProfile(true)} notify={notify} />
      ) : (
        <Workspace currentUser={currentUser} myClients={myClients} activeClientId={activeClientId} setActiveClientId={setActiveClientId} onLogout={handleLogout} onOpenProfile={() => setShowProfile(true)} notify={notify} />
      )}
      {showProfile && currentUser && (
        <ProfileModal currentUser={currentUser} onClose={() => setShowProfile(false)} onSaved={handleProfileSaved} notify={notify} />
      )}
      {toast && <Toast message={toast.message} kind={toast.kind} onClose={() => setToast(null)} />}
    </div>
  );
}
