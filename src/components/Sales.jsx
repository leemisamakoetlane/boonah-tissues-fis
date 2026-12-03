import { useState } from "react";
import { collection, doc, increment, writeBatch } from "firebase/firestore";
import { ShoppingCart, UploadCloud, Download, UserPlus } from "lucide-react";
import { db } from "../firebase";
import { CLIENTS, VAT_RATE } from "../utils/seedData";
import { fmt, fmtDate, round2, mkRef, parseCSV, downloadText, isoDaysAgo } from "../utils/helpers";

const normChannel = (r) => {
  const t = `${r.channel} ${r.source}`.toLowerCase();
  if (t.includes("aronium") || t.includes("pos")) return "Aronium POS";
  if (t.includes("odoo")) return "Odoo Wholesale";
  return "Direct B2B";
};

export default function Sales({ data }) {
  const fgs = data.inventory.filter((i) => i.type === "fg");

  // Combine default seed clients with any new clients previously used in orders
  const historicalClients = data.orders.map((o) => o.client).filter(Boolean);
  const [customClients, setCustomClients] = useState([]);
  const allClients = Array.from(new Set([...CLIENTS, ...historicalClients, ...customClients]));

  const [client, setClient] = useState(CLIENTS[0]);
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("");
  const [msg, setMsg] = useState(null);
  const [csvMsg, setCsvMsg] = useState(null);

  const item = fgs.find((f) => f.id === (productId || fgs[0]?.id));
  const q = Number(qty);
  const subtotal = item && q > 0 ? round2(q * item.price) : 0;
  const vat = round2(subtotal * VAT_RATE);
  const total = round2(subtotal + vat);

  const handleAddNewClient = () => {
    const trimmed = newClientName.trim();
    if (!trimmed) return;
    setCustomClients((prev) => [...prev, trimmed]);
    setClient(trimmed);
    setNewClientName("");
    setIsAddingClient(false);
  };

  const submit = (e) => {
    e.preventDefault();
    const activeClient = isAddingClient ? newClientName.trim() : client;
    if (!activeClient) return setMsg({ err: true, text: "Select or enter a customer name." });
    if (!item || !(q > 0)) return setMsg({ err: true, text: "Enter a bale quantity greater than zero." });
    if (item.qty < q) return setMsg({ err: true, text: `Only ${item.qty} bales of ${item.name} in stock.` });

    if (isAddingClient) {
      setCustomClients((prev) => [...prev, activeClient]);
      setClient(activeClient);
      setNewClientName("");
      setIsAddingClient(false);
    }

    const ref = mkRef("SO");
    const now = Date.now();
    const w = writeBatch(db);
    w.update(doc(db, "inventory", item.id), { qty: increment(-q) });
    w.set(doc(collection(db, "orders")), {
      ts: now, ref, client: activeClient, productId: item.id, productName: item.name, qty: q, price: item.price, unitCost: item.unitCost, subtotal, vat, total,
    });
    w.set(doc(collection(db, "sales")), {
      ts: now, channel: "Direct B2B", description: `${ref} - ${activeClient}`, amount: subtotal, vat,
    });
    w.set(doc(collection(db, "ledger")), {
      ts: now, dept: "Sales", ref, debit: "Accounts Receivable", credit: "Sales Revenue & VAT Payable", amount: total,
    });
    // Cost of sales: relieve finished goods at the current weighted-average unit cost
    w.set(doc(collection(db, "ledger")), {
      ts: now, dept: "Sales", ref: `${ref} (COGS)`, debit: "Cost of Goods Sold", credit: "Finished Goods Inventory", amount: round2(q * item.unitCost),
    });
    w.commit().catch((err) => setMsg({ err: true, text: err.message }));
    setMsg({ text: `${ref} created for ${activeClient}: total ${fmt(total)} (incl. VAT ${fmt(vat)}).` });
    setQty("");
  };

  const sampleCSV = () =>
    downloadText("sample_aronium_odoo.csv", [
      "Date,Source,Channel,Description,Amount",
      `${isoDaysAgo(3)},Aronium,Aronium POS,Retail counter sales,4250.00`,
      `${isoDaysAgo(2)},Aronium,Aronium POS,Retail counter sales,3980.50`,
      `${isoDaysAgo(2)},Odoo Online,Odoo Wholesale,Wholesale invoice INV/2026/0050,12800.00`,
      `${isoDaysAgo(1)},Odoo Online,Odoo Wholesale,Wholesale invoice INV/2026/0051,9600.00`,
      `${isoDaysAgo(0)},Aronium,Aronium POS,Retail counter sales,5120.75`,
    ].join("\n"));

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const rows = parseCSV(await file.text()).slice(0, 200);
    const w = writeBatch(db);
    let ok = 0, skipped = 0;
    rows.forEach((r, i) => {
      const amount = parseFloat(String(r.amount).replace(/[^0-9.\-]/g, ""));
      const d = new Date(r.date);
      if (!(amount > 0) || isNaN(d)) { skipped++; return; }
      const channel = normChannel(r);
      const v = round2(amount * VAT_RATE);
      w.set(doc(collection(db, "sales")), { ts: d.getTime() + i, channel, description: r.description || r.source, amount, vat: v });
      w.set(doc(collection(db, "ledger")), {
        ts: d.getTime() + i, dept: "Sales", ref: `CSV-${channel === "Aronium POS" ? "POS" : "ODOO"}-${i + 1}`,
        debit: "Cash/Bank", credit: "Sales Revenue & VAT Payable", amount: round2(amount + v),
      });
      ok++;
    });
    if (!ok) return setCsvMsg({ err: true, text: "No valid rows. Expected columns: Date, Source, Channel, Description, Amount." });
    w.commit().catch((err) => setCsvMsg({ err: true, text: err.message }));
    setCsvMsg({ text: `Synced ${ok} row(s) to Firestore${skipped ? `, skipped ${skipped} invalid` : ""}. Amounts are treated as net of VAT; 15% VAT is added in the ledger.` });
  };

  return (
    <div>
      <div className="grid2">
        <div className="card">
          <h3><ShoppingCart size={18} /> Create B2B Wholesale Order</h3>
          <form onSubmit={submit}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label>Client</label>
              <button
                type="button"
                className="link"
                style={{ fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: "4px", margin: 0 }}
                onClick={() => setIsAddingClient(!isAddingClient)}
              >
                <UserPlus size={14} /> {isAddingClient ? "Select existing client" : "+ Add new customer"}
              </button>
            </div>

            {isAddingClient ? (
              <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                <input
                  type="text"
                  placeholder="e.g. Shoprite Maseru or St. Stephen's High"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <button type="button" className="btn small" onClick={handleAddNewClient}>
                  Save
                </button>
              </div>
            ) : (
              <select value={client} onChange={(e) => setClient(e.target.value)}>
                {allClients.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}

            <label>Product</label>
            <select value={item?.id || ""} onChange={(e) => setProductId(e.target.value)}>
              {fgs.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.qty} in stock @ {fmt(f.price)})</option>)}
            </select>
            <label>Bale quantity</label>
            <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} />
            <div className="hint">
              Subtotal {fmt(subtotal)} | VAT 15% {fmt(vat)} | <b>Total {fmt(total)}</b><br />
              Journals: Dr Accounts Receivable / Cr Sales Revenue &amp; VAT Payable; Dr Cost of Goods Sold / Cr Finished Goods Inventory
            </div>
            <button className="btn primary" type="submit">Create order</button>
          </form>
          {msg && <div className={`notice ${msg.err ? "err" : "ok"}`}>{msg.text}</div>}
        </div>

        <div className="card">
          <h3><UploadCloud size={18} /> Aronium POS &amp; Odoo CSV Sync Bridge</h3>
          <p className="muted">Upload a CSV with columns <code>Date, Source, Channel, Description, Amount</code>.</p>
          <input type="file" accept=".csv,text/csv" onChange={upload} />
          <button className="btn" onClick={sampleCSV}><Download size={16} /> Download Sample Aronium/Odoo CSV</button>
          {csvMsg && <div className={`notice ${csvMsg.err ? "err" : "ok"}`}>{csvMsg.text}</div>}
        </div>
      </div>

      <div className="card">
        <h3>Recent Sales Feed</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Channel</th><th>Description</th><th>Net</th><th>VAT</th></tr></thead>
            <tbody>
              {[...data.sales].sort((a, z) => z.ts - a.ts).slice(0, 25).map((s) => (
                <tr key={s.id}>
                  <td>{fmtDate(s.ts)}</td><td>{s.channel}</td><td>{s.description}</td>
                  <td className="num">{fmt(s.amount)}</td><td className="num">{fmt(s.vat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
