import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, doc, getDocs, limit, onSnapshot, query, where } from "firebase/firestore";
import {
  LayoutDashboard, PackageSearch, Cog, ShoppingCart, BookOpen, LogOut, Factory, ShieldAlert, Scale
} from "lucide-react";
import { auth, db } from "./firebase";
import { COLLECTIONS, ROLES, seedDemoData } from "./utils/seedData";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import Procurement from "./components/Procurement";
import Manufacturing from "./components/Manufacturing";
import Sales from "./components/Sales";
import Finance from "./components/Finance";
import Reports from "./components/Reports";
import "./App.css";

const TABS = [
  { id: "dashboard", label: "Executive Dashboard", icon: LayoutDashboard, view: Dashboard },
  { id: "procurement", label: "Procurement & Warehouse", icon: PackageSearch, view: Procurement },
  { id: "manufacturing", label: "Manufacturing", icon: Cog, view: Manufacturing },
  { id: "sales", label: "Sales & Distribution", icon: ShoppingCart, view: Sales },
  { id: "finance", label: "Finance & Ledger", icon: BookOpen, view: Finance },
  { id: "reports", label: "Financial Reports", icon: Scale, view: Reports },
];

// Dynamically matches the Firestore role string against whatever keys exist in ROLES
function normalizeRole(firestoreRole = "") {
  const r = String(firestoreRole).toLowerCase().trim();
  const keys = Object.keys(ROLES);

  // 1. Direct match against ROLES keys or labels in seedData.js
  const exact = keys.find(
    (k) =>
      k.toLowerCase() === r ||
      ROLES[k]?.label?.toLowerCase().includes(r) ||
      r.includes(k.toLowerCase()) ||
      r.includes(ROLES[k]?.label?.toLowerCase() || "___")
  );
  if (exact) return exact;

  // 2. Keyword fallback mapping
  if (r.includes("exec") || r.includes("owner") || r.includes("admin") || r.includes("manager")) {
    return keys.find((k) => k.includes("exec") || k.includes("owner")) || keys[0];
  }
  if (r.includes("procure") || r.includes("warehouse") || r.includes("stock")) {
    return keys.find((k) => k.includes("proc") || k.includes("ware")) || keys[0];
  }
  if (r.includes("factory") || r.includes("superv") || r.includes("manufact") || r.includes("prod") || r.includes("ops")) {
    return keys.find((k) => k.includes("fact") || k.includes("sup") || k.includes("manu") || k.includes("prod")) || keys[0];
  }
  if (r.includes("sale") || r.includes("distrib")) {
    return keys.find((k) => k.includes("sale")) || keys[0];
  }
  if (r.includes("financ") || r.includes("account")) {
    return keys.find((k) => k.includes("fin") || k.includes("acc")) || keys[0];
  }
  return null;
}

const EMPTY = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));

export default function App() {
  const [user, setUser] = useState(undefined);
  const [userProfile, setUserProfile] = useState(undefined);
  const [profileError, setProfileError] = useState("");
  const [tab, setTab] = useState("dashboard");
  const [data, setData] = useState(EMPTY);

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    if (!u) {
      setUserProfile(undefined);
      setProfileError("");
    }
  }), []);

  // Listen to users/{uid} AND fallback to matching by email if Document ID was mistyped
  useEffect(() => {
    if (!user) return;
    setProfileError("");

    const unsubDoc = onSnapshot(
      doc(db, "users", user.uid),
      async (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data());
        } else {
          try {
            const q = query(collection(db, "users"), where("email", "==", user.email), limit(1));
            const emailSnap = await getDocs(q);
            if (!emailSnap.empty) {
              setUserProfile(emailSnap.docs[0].data());
            } else {
              setUserProfile(null);
            }
          } catch (fallbackErr) {
            setProfileError(fallbackErr.message);
            setUserProfile(null);
          }
        }
      },
      (err) => {
        setProfileError(err.message);
        setUserProfile(null);
      }
    );
    return () => unsubDoc();
  }, [user]);

  const roleKey = userProfile ? normalizeRole(userProfile.role) : null;
  const roleConfig = roleKey && ROLES[roleKey] ? ROLES[roleKey] : null;
  const allowed = roleConfig ? roleConfig.tabs : [];

  // Real-time sync + automatic first-load seed once authorized
  useEffect(() => {
    if (!user || !roleConfig) return;
    const unsubs = COLLECTIONS.map((c) =>
      onSnapshot(
        collection(db, c),
        (snap) => setData((d) => ({ ...d, [c]: snap.docs.map((x) => ({ id: x.id, ...x.data() })) })),
        (err) => console.error(`Firestore ${c}:`, err.message)
      )
    );
    (async () => {
      try {
        const s = await getDocs(query(collection(db, "inventory"), limit(1)));
        if (s.empty) await seedDemoData(db);
      } catch (e) {
        console.error("Seed check failed:", e.message);
      }
    })();
    return () => unsubs.forEach((u) => u());
  }, [user, roleConfig]);

  // Automatically jump to the employee's first allowed tab when they log in
  useEffect(() => {
    if (allowed.length > 0 && !allowed.includes(tab)) {
      setTab(allowed[0]);
    }
  }, [roleKey]); // eslint-disable-line

  if (user === undefined) return <div className="splash">Loading...</div>;
  if (!user) return <Login />;
  if (userProfile === undefined) return <div className="splash">Verifying employee role...</div>;

  // Block access if user exists in Auth but has not been assigned a valid role in Firestore 'users'
  if (!roleConfig) {
    return (
      <div className="login-wrap">
        <div className="login-card" style={{ textAlign: "center" }}>
          <div className="login-logo" style={{ background: "#fef2f2", color: "#dc2626" }}>
            <ShieldAlert size={30} />
          </div>
          <h2>Role Not Assigned</h2>
          <p className="muted" style={{ marginBottom: "10px" }}>
            Logged in as <strong>{user.email}</strong>
          </p>
          <div style={{ textAlign: "left", fontSize: "0.78rem", background: "#f1f5f9", padding: "10px", borderRadius: "6px", marginBottom: "14px", wordBreak: "break-all" }}>
            <div><strong>Required Firestore Document ID:</strong><br /><code>{user.uid}</code></div>
            <div style={{ marginTop: "6px" }}>
              <strong>Diagnostic Status:</strong>{" "}
              {profileError
                ? `Firestore Error: ${profileError}`
                : userProfile === null
                ? "No document found in 'users' matching this UID or email."
                : `Document found, but role "${userProfile.role}" is not recognized.`}
            </div>
          </div>
          <button className="btn primary" onClick={() => signOut(auth)}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </div>
    );
  }

  const ActiveTabObj = TABS.find((t) => t.id === tab) || TABS.find((t) => allowed.includes(t.id));
  const Active = ActiveTabObj.view;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Factory size={22} /> Boonah Tissues FIS Hub</div>
        <div className="top-actions">
          <div className="role" style={{ background: "rgba(255,255,255,0.1)", padding: "6px 12px", borderRadius: "6px", fontSize: "0.85rem" }}>
            <strong>{userProfile.name || user.email}</strong> &bull; {roleConfig.label}
          </div>

          <button className="btn small ghost" onClick={() => signOut(auth)}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </header>

      <nav className="tabs">
        {TABS.filter((t) => allowed.includes(t.id)).map((t) => (
          <button key={t.id} className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
            <t.icon size={17} /> {t.label}
          </button>
        ))}
      </nav>

      <main className="content">
        <Active data={data} />
      </main>
      <footer className="foot">Currency: Lesotho Loti (LSL) | VAT 15% | Logged in as {user.email}</footer>
    </div>
  );
}
