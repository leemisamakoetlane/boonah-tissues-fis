import { useState } from "react";
import { collection, doc, increment, writeBatch } from "firebase/firestore";
import { PackagePlus } from "lucide-react";
import { db } from "../firebase";
import { SUPPLIERS } from "../utils/seedData";
import { fmt, round2, mkRef } from "../utils/helpers";

export default function Procurement({ data }) {
  const raws = data.inventory.filter((i) => i.type === "raw");
  const [supplier, setSupplier] = useState(SUPPLIERS[0]);
  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("");
  const [msg, setMsg] = useState(null);

  const item = raws.find((r) => r.id === (itemId || raws[0]?.id));
  const q = Number(qty);
  const amount = item && q > 0 ? round2(q * item.unitCost) : 0;

  const submit = (e) => {
    e.preventDefault();
    if (!item || !(q > 0)) return setMsg({ err: true, text: "Enter a quantity greater than zero." });
    const ref = mkRef("GRN");
    const b = writeBatch(db);
    b.update(doc(db, "inventory", item.id), { qty: increment(q) });
    b.set(doc(collection(db, "ledger")), {
      ts: Date.now(), dept: "Procurement", ref: `${ref} (${supplier})`,
      debit: "Raw Material Inventory", credit: "Accounts Payable", amount,
    });
    b.commit().catch((err) => setMsg({ err: true, text: err.message }));
    setMsg({ text: `Received ${q} x ${item.name} from ${supplier}. Journal posted: ${fmt(amount)}.` });
    setQty("");
  };

  return (
    <div className="grid2">
      <div className="card">
        <h3><PackagePlus size={18} /> Receive Supplier Stock</h3>
        <form onSubmit={submit}>
          <label>Supplier</label>
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            {SUPPLIERS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <label>Raw material</label>
          <select value={item?.id || ""} onChange={(e) => setItemId(e.target.value)}>
            {raws.map((r) => <option key={r.id} value={r.id}>{r.name} @ {fmt(r.unitCost)}</option>)}
          </select>
          <label>Quantity ({item?.unit || "units"})</label>
          <input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} />
          <div className="hint">Journal: Dr Raw Material Inventory / Cr Accounts Payable = <b>{fmt(amount)}</b></div>
          <button className="btn primary" type="submit">Receive stock</button>
        </form>
        {msg && <div className={`notice ${msg.err ? "err" : "ok"}`}>{msg.text}</div>}
      </div>

      <div className="card">
        <h3>Live Inventory</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Item</th><th>Type</th><th>Unit cost</th><th>On hand</th><th>Min</th><th>Value</th></tr></thead>
            <tbody>
              {data.inventory.map((i) => (
                <tr key={i.id}>
                  <td>{i.name}</td>
                  <td>{i.type === "raw" ? "Raw material" : "Finished good"}</td>
                  <td className="num">{fmt(i.unitCost)}</td>
                  <td className="num">
                    {i.qty} {i.unit}{" "}
                    {i.qty < i.min && <span className="badge bad">LOW</span>}
                  </td>
                  <td className="num">{i.min}</td>
                  <td className="num">{fmt(i.qty * i.unitCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
