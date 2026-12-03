import { useState } from "react";
import { collection, doc, writeBatch } from "firebase/firestore";
import { Wallet, UploadCloud, Download, Lock } from "lucide-react";
import { db } from "../firebase";
import Payments from "./Payments";
import { EXPENSE_TYPES, DEPARTMENTS } from "../utils/seedData";
import { fmt, fmtDate, round2, mkRef, parseCSV, downloadText, isoDaysAgo } from "../utils/helpers";

export default function Finance({ data }) {
  const [category, setCategory] = useState(EXPENSE_TYPES[0]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState(null);
  const [csvMsg, setCsvMsg] = useState(null);
  const [dept, setDept] = useState("All");
  const [search, setSearch] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const a = Number(amount);
    if (!(a > 0)) return setMsg({ err: true, text: "Enter an amount greater than zero." });
    const ref = mkRef("EXP");
    const now = Date.now();
    const w = writeBatch(db);
    w.set(doc(collection(db, "expenses")), { ts: now, ref, category, description, amount: round2(a) });
    w.set(doc(collection(db, "ledger")), {
      ts: now, dept: "Finance", ref: `${ref} (${category})`, debit: "Operating Expense", credit: "Cash/Bank", amount: round2(a),
    });
    w.commit().catch((err) => setMsg({ err: true, text: err.message }));
    setMsg({ text: `${category} of ${fmt(a)} recorded and posted to the ledger.` });
    setAmount(""); setDescription("");
  };

  const sampleCSV = () =>
    downloadText("sample_manager_expenses.csv", [
      "Date,Category,Description,Amount",
      `${isoDaysAgo(4)},LEC Electricity,Monthly electricity,2950.00`,
      `${isoDaysAgo(3)},Delivery Diesel,Delivery run - Mohale's Hoek,1420.00`,
      `${isoDaysAgo(2)},Factory Wages,Weekly wages,6200.00`,
      `${isoDaysAgo(1)},Machine Maintenance,Cutter blade replacement,1180.00`,
    ].join("\n"));

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const rows = parseCSV(await file.text()).slice(0, 200);
    const w = writeBatch(db);
    let ok = 0, skipped = 0;
    rows.forEach((r, i) => {
      const a = parseFloat(String(r.amount).replace(/[^0-9.\-]/g, ""));
      const d = new Date(r.date);
      if (!(a > 0) || isNaN(d)) { skipped++; return; }
      const cat = r.category || "Other";
      const ref = `MGR-${i + 1}`;
      w.set(doc(collection(db, "expenses")), { ts: d.getTime() + i, ref, category: cat, description: r.description || "", amount: round2(a) });
      w.set(doc(collection(db, "ledger")), {
        ts: d.getTime() + i, dept: "Finance", ref: `${ref} (${cat})`, debit: "Operating Expense", credit: "Cash/Bank", amount: round2(a),
      });
      ok++;
    });
    if (!ok) return setCsvMsg({ err: true, text: "No valid rows. Expected columns: Date, Category, Description, Amount." });
    w.commit().catch((err) => setCsvMsg({ err: true, text: err.message }));
    setCsvMsg({ text: `Imported ${ok} expense(s)${skipped ? `, skipped ${skipped} invalid` : ""}.` });
  };

  const rows = [...data.ledger]
    .sort((a, z) => z.ts - a.ts)
    .filter((l) => dept === "All" || l.dept === dept)
    .filter((l) => !search || `${l.ref} ${l.debit} ${l.credit}`.toLowerCase().includes(search.toLowerCase()));
  const total = rows.reduce((t, l) => t + l.amount, 0);

  return (
    <div>
      <div className="grid2">
        <div className="card">
          <h3><Wallet size={18} /> Log Operating Expense</h3>
          <form onSubmit={submit}>
            <label>Expense type</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {EXPENSE_TYPES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <label>Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional note" />
            <label>Amount (LSL)</label>
            <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <div className="hint">Journal: Dr Operating Expense / Cr Cash/Bank</div>
            <button className="btn primary" type="submit">Record expense</button>
          </form>
          {msg && <div className={`notice ${msg.err ? "err" : "ok"}`}>{msg.text}</div>}
        </div>
        <div className="card">
          <h3><UploadCloud size={18} /> Manager.io Expense Sync</h3>
          <p className="muted">Upload a CSV with columns <code>Date, Category, Description, Amount</code>.</p>
          <input type="file" accept=".csv,text/csv" onChange={upload} />
          <button className="btn" onClick={sampleCSV}><Download size={16} /> Download Sample Manager.io CSV</button>
          {csvMsg && <div className={`notice ${csvMsg.err ? "err" : "ok"}`}>{csvMsg.text}</div>}
        </div>
      </div>

      <Payments data={data} />

      <div className="card">
        <h3><Lock size={18} /> Double-Entry General Ledger (read-only audit log)</h3>
        <div className="filters">
          <select value={dept} onChange={(e) => setDept(e.target.value)}>
            <option>All</option>
            {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
          </select>
          <input placeholder="Search reference or account..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <span className="muted">{rows.length} entries | {fmt(total)}</span>
        </div>
        <div className="table-wrap tall">
          <table>
            <thead><tr><th>Timestamp</th><th>Department</th><th>Reference</th><th>Debit Account</th><th>Credit Account</th><th>Amount LSL</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.ts)}</td><td>{l.dept}</td><td>{l.ref}</td>
                  <td>{l.debit}</td><td>{l.credit}</td><td className="num">{fmt(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
