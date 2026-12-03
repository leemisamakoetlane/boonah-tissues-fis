
import { useState } from "react";
import { collection, doc, writeBatch } from "firebase/firestore";
import { Wallet, UploadCloud, Download, Lock } from "lucide-react";
import { db } from "../firebase";
import Payments from "./Payments";
import { EXPENSE_TYPES, DEPARTMENTS } from "../utils/seedData";
import {
  fmt, fmtDate, round2, mkRef, parseCSV,
  downloadText, isoDaysAgo
} from "../utils/helpers";

export default function Finance({ data }) {
  const [category, setCategory] = useState(EXPENSE_TYPES[0]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [expenseDept, setExpenseDept] = useState("Finance");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");

  const [msg, setMsg] = useState(null);
  const [csvMsg, setCsvMsg] = useState(null);
  const [dept, setDept] = useState("All");
  const [search, setSearch] = useState("");

  const submit = async (e) => {
    e.preventDefault();

    const a = Number(amount);

    if (!(a > 0)) {
      return setMsg({
        err: true,
        text: "Enter an amount greater than zero."
      });
    }

    if (!expenseDate) {
      return setMsg({
        err: true,
        text: "Select an expense date."
      });
    }

    const ref = mkRef("EXP");
    const now = Date.now();

    // Use the selected expense date for financial reporting.
    const ts = new Date(
      `${expenseDate}T12:00:00`
    ).getTime();

    const w = writeBatch(db);

    w.set(doc(collection(db, "expenses")), {
      ts,
      createdAt: now,
      ref,
      category,
      description,
      department: expenseDept,
      paymentMethod,
      amount: round2(a),
      source: "Manual Entry"
    });

    w.set(doc(collection(db, "ledger")), {
      ts,
      dept: expenseDept,
      ref: `${ref} (${category})`,
      debit: "Operating Expense",
      credit: paymentMethod === "Cash"
        ? "Cash"
        : "Bank",
      amount: round2(a)
    });

    try {
      await w.commit();

      setMsg({
        text: `${category} expense of ${fmt(a)} recorded successfully.`
      });

      setAmount("");
      setDescription("");
      setPaymentMethod("Bank Transfer");
    } catch (err) {
      setMsg({
        err: true,
        text: err.message
      });
    }
  };

  const sampleCSV = () =>
    downloadText(
      "sample_manager_expenses.csv",
      [
        "Date,Category,Description,Amount",
        `${isoDaysAgo(4)},Electricity,Monthly electricity,2950.00`,
        `${isoDaysAgo(3)},Delivery Diesel,Delivery run,1420.00`,
        `${isoDaysAgo(2)},Factory Wages,Weekly wages,6200.00`,
        `${isoDaysAgo(1)},Machine Maintenance,Cutter blade replacement,1180.00`
      ].join("\n")
    );

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";

    if (!file) return;

    try {
      const rows = parseCSV(await file.text()).slice(0, 200);

      const w = writeBatch(db);
      let ok = 0;
      let skipped = 0;

      rows.forEach((r, i) => {
        const a = parseFloat(
          String(r.amount).replace(/[^0-9.\-]/g, "")
        );

        const d = new Date(r.date);

        if (
          !(a > 0) ||
          !Number.isFinite(a) ||
          isNaN(d.getTime())
        ) {
          skipped++;
          return;
        }

        const cat = r.category || "Other";
        const ref = mkRef("IMP");

        w.set(doc(collection(db, "expenses")), {
          ts: d.getTime(),
          ref,
          category: cat,
          description: r.description || "",
          amount: round2(a),
          department: "Finance",
          paymentMethod: "Imported",
          source: "CSV Import"
        });

        w.set(doc(collection(db, "ledger")), {
          ts: d.getTime(),
          dept: "Finance",
          ref: `${ref} (${cat})`,
          debit: "Operating Expense",
          credit: "Cash/Bank",
          amount: round2(a)
        });

        ok++;
      });

      if (!ok) {
        return setCsvMsg({
          err: true,
          text: "No valid rows found. Check the CSV columns."
        });
      }

      await w.commit();

      setCsvMsg({
        text: `Imported ${ok} expense(s)${
          skipped ? `, skipped ${skipped} invalid row(s)` : ""
        }.`
      });

    } catch (err) {
      setCsvMsg({
        err: true,
        text: err.message
      });
    }
  };

  const rows = [...data.ledger]
    .sort((a, z) => z.ts - a.ts)
    .filter((l) => dept === "All" || l.dept === dept)
    .filter((l) =>
      !search ||
      `${l.ref} ${l.debit} ${l.credit}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );

  const total = rows.reduce(
    (t, l) => t + Number(l.amount || 0),
    0
  );

  return (
    <div>
      <div className="grid2">

        {/* Manual Expense Entry */}
        <div className="card">
          <h3>
            <Wallet size={18} />
            Record Operating Expense
          </h3>

          <form onSubmit={submit}>
            <label>Expense Date</label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />

            <label>Expense Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {EXPENSE_TYPES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <label>Responsible Department</label>
            <select
              value={expenseDept}
              onChange={(e) => setExpenseDept(e.target.value)}
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <label>Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the expense"
            />

            <label>Amount (LSL)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            <label>Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              <option>Cash</option>
              <option>Bank Transfer</option>
              <option>Cheque</option>
              <option>M-Pesa</option>
              <option>Other</option>
            </select>

            <div className="hint">
              Journal: Dr Operating Expense / Cr Cash or Bank.
            </div>

            <button className="btn primary" type="submit">
              Record Expense
            </button>
          </form>

          {msg && (
            <div className={`notice ${msg.err ? "err" : "ok"}`}>
              {msg.text}
            </div>
          )}
        </div>

        {/* CSV Import */}
        <div className="card">
          <h3>
            <UploadCloud size={18} />
            Import Expenses
          </h3>

          <p className="muted">
            Import historical expenses using a CSV file.
          </p>

          <p className="hint">
            Required columns: Date, Category, Description, Amount.
          </p>

          <input
            type="file"
            accept=".csv,text/csv"
            onChange={upload}
          />

          <button className="btn" onClick={sampleCSV}>
            <Download size={16} />
            Download Sample CSV
          </button>

          {csvMsg && (
            <div className={`notice ${csvMsg.err ? "err" : "ok"}`}>
              {csvMsg.text}
            </div>
          )}
        </div>
      </div>

      <Payments data={data} />

      {/* General Ledger */}
      <div className="card">
        <h3>
          <Lock size={18} />
          Double-Entry General Ledger (read-only audit log)
        </h3>

        <div className="filters">
          <select
            value={dept}
            onChange={(e) => setDept(e.target.value)}
          >
            <option>All</option>
            {DEPARTMENTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>

          <input
            placeholder="Search reference or account..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <span className="muted">
            {rows.length} entries | {fmt(total)}
          </span>
        </div>

        <div className="table-wrap tall">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Department</th>
                <th>Reference</th>
                <th>Debit Account</th>
                <th>Credit Account</th>
                <th>Amount LSL</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.ts)}</td>
                  <td>{l.dept}</td>
                  <td>{l.ref}</td>
                  <td>{l.debit}</td>
                  <td>{l.credit}</td>
                  <td className="num">{fmt(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
