import { useState } from "react";
import { collection, doc, writeBatch } from "firebase/firestore";
import { HandCoins } from "lucide-react";
import { db } from "../firebase";
import { fmt, fmtDate } from "../utils/helpers";

// Open payables / receivables are derived from the ledger itself, so no new collection is needed.
// A bill is "paid" when a ledger entry with ref "PAY <ref>" exists; an invoice is "received" when "RCT <ref>" exists.
export default function Payments({ data }) {
  const ledger = data.ledger || [];
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState({});

  const paid = new Set(ledger.filter((l) => l.debit === "Accounts Payable").map((l) => l.ref));
  const received = new Set(ledger.filter((l) => l.credit === "Accounts Receivable").map((l) => l.ref));

  const payables = ledger
    .filter((l) => l.dept === "Procurement" && l.credit === "Accounts Payable" && !paid.has(`PAY ${l.ref}`))
    .sort((a, z) => z.ts - a.ts);
  const receivables = ledger
    .filter((l) => l.dept === "Sales" && l.debit === "Accounts Receivable" && !received.has(`RCT ${l.ref}`))
    .sort((a, z) => z.ts - a.ts);

  const settle = (l, kind) => {
    if (busy[l.id]) return;
    setBusy((b) => ({ ...b, [l.id]: true }));
    const isPay = kind === "pay";
    const w = writeBatch(db);
    w.set(doc(collection(db, "ledger")), {
      ts: Date.now(), dept: "Finance",
      ref: `${isPay ? "PAY" : "RCT"} ${l.ref}`,
      debit: isPay ? "Accounts Payable" : "Cash/Bank",
      credit: isPay ? "Cash/Bank" : "Accounts Receivable",
      amount: l.amount,
    });
    w.commit().catch((err) => setMsg({ err: true, text: err.message }));
    setMsg({ text: `${isPay ? "Payment" : "Receipt"} of ${fmt(l.amount)} posted for ${l.ref}.` });
  };

  const totalAP = payables.reduce((t, l) => t + l.amount, 0);
  const totalAR = receivables.reduce((t, l) => t + l.amount, 0);

  return (
    <div className="grid2" style={{ marginBottom: "1rem" }}>
      <div className="card">
        <h3><HandCoins size={18} /> Supplier Payables (open: {fmt(totalAP)})</h3>
        <div className="hint">Pay in full: Dr Accounts Payable / Cr Cash/Bank</div>
        <div className="table-wrap" style={{ maxHeight: 260, overflowY: "auto" }}>
          <table>
            <thead><tr><th>Date</th><th>Bill</th><th>Amount</th><th></th></tr></thead>
            <tbody>
              {payables.length === 0 && <tr><td colSpan={4} className="muted">No open supplier bills.</td></tr>}
              {payables.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.ts)}</td><td>{l.ref}</td><td className="num">{fmt(l.amount)}</td>
                  <td><button className="btn small" disabled={busy[l.id]} onClick={() => settle(l, "pay")}>Mark paid</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3><HandCoins size={18} /> Customer Receivables (open: {fmt(totalAR)})</h3>
        <div className="hint">Receive in full: Dr Cash/Bank / Cr Accounts Receivable</div>
        <div className="table-wrap" style={{ maxHeight: 260, overflowY: "auto" }}>
          <table>
            <thead><tr><th>Date</th><th>Invoice</th><th>Amount</th><th></th></tr></thead>
            <tbody>
              {receivables.length === 0 && <tr><td colSpan={4} className="muted">No open customer invoices.</td></tr>}
              {receivables.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.ts)}</td><td>{l.ref}</td><td className="num">{fmt(l.amount)}</td>
                  <td><button className="btn small" disabled={busy[l.id]} onClick={() => settle(l, "receive")}>Record receipt</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {msg && <div className={`notice ${msg.err ? "err" : "ok"}`} style={{ gridColumn: "1 / -1" }}>{msg.text}</div>}
    </div>
  );
}
