import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, getDocs, limit, onSnapshot, query } from "firebase/firestore";
import {
  LayoutDashboard, PackageSearch, Cog, ShoppingCart, BookOpen, RotateCcw, LogOut, Factory,
} from "lucide-react";
import { auth, db } from "./firebase";
import { COLLECTIONS, ROLES, seedDemoData, resetDemoData } from "./utils/seedData";
import Login from "./components/Login";
import Dashboard from "./components/Dashboard";
import Procurement from "./components/Procurement";
import Manufacturing from "./components/Manufacturing";
import Sales from "./components/Sales";
import Finance from "./components/Finance";
import "./App.css";

const TABS = [
  { id: "dashboard", label: "Executive Dashboard", icon: LayoutDashboard, view: Dashboard },
  { id: "procurement", label: "Procurement & Warehouse", icon: PackageSearch, view: Procurement },
  { id: "manufacturing", label: "Manufacturing", icon: Cog, view: Manufacturing },
  { id: "sales", label: "Sales & Distribution", icon: ShoppingCart, view: Sales },
  { id: "finance", label: "Finance & Ledger", icon: BookOpen, view: Finance },
];
const EMPTY = Object.fromEntries(COLLECTIONS.map((c) => [c, []]));

export default function App() {
  const [user, setUser] = useState(undefined);
  const [role, setRole] = useState("executive");
  const [tab, setTab] = useState("dashboard");
  const [data, setData] = useState(EMPTY);
  const [resetting, setResetting] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  // Real-time sync + automatic first-load seed
  useEffect(() => {
    if (!user) return;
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
  }, [user]);

  const allowed = ROLES[role].tabs;
  useEffect(() => {
    if (!allowed.includes(tab)) setTab("dashboard");
  }, [role]); // eslint-disable-line

  const reset = async () => {
    if (!window.confirm("Reset all demo data to the original seed? This deletes every transaction.")) return;
    setResetting(true);
    try { await resetDemoData(db); } catch (e) { alert("Reset failed: " + e.message); }
    setResetting(false);
  };

  if (user === undefined) return <div className="splash">Loading...</div>;
  if (!user) return <Login />;

  const Active = TABS.find((t) => t.id === tab).view;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Factory size={22} /> Boonah Tissues FIS Hub</div>
        <div className="top-actions">
          <label className="role">
            Role
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
            </select>
          </label>
          <button className="btn small" onClick={reset} disabled={resetting}>
            <RotateCcw size={15} /> {resetting ? "Resetting..." : "Reset Demo Data"}
          </button>
          <button className="btn small ghost" onClick={() => signOut(auth)}>
            <LogOut size={15} /> {user.isAnonymous ? "Exit demo" : "Sign out"}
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
      <footer className="foot">Currency: Lesotho Loti (LSL) | VAT 15% | Demo data is fictional</footer>
    </div>
  );
}
