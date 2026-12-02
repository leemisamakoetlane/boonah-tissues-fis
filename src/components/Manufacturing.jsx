import { useState } from "react";
import { collection, doc, increment, writeBatch } from "firebase/firestore";
import { Cog } from "lucide-react";
import { db } from "../firebase";
import {
  IDS, CORES_PER_BALE, WRAPPERS_PER_BALE, LABOUR_OVERHEAD, costBatch,
} from "../utils/seedData";
import { fmt, fmtDate, round2, mkRef } from "../utils/helpers";

const PRODUCTS = [
  { id: IDS.fg2, label: "2-Ply 48-Roll Bale" },
  { id: IDS.fg1, label: "1-Ply 48-Roll Bale" },
];

export default function Manufacturing({ data }) {
  const inv = data.inventory;
  const [productId, setProductId] = useState(IDS.fg2);
  const [jumbo, setJumbo] = useState("");
  const [bales, setBales] = useState("");
  const [scrap, setScrap] = useState("");
  const [msg, setMsg] = useState(null);

  const j = Number(jumbo), b = Number(bales), s = Number(scrap) || 0;
  const preview = j > 0 && b > 0 ? costBatch(inv, j, b) : null;

  const submit = (e) => {
    e.preventDefault();
    if (!(j > 0) || !(b > 0) || s < 0) return setMsg({ err: true, text: "Enter valid jumbo rolls, bales and scrap." });
    const get = (id) => inv.find((i) => i.id === id);
    const cores = b * CORES_PER_BALE, wraps = b * WRAPPERS_PER_BALE;
    const short = [];
    if (get(IDS.jumbo)?.qty < j) short.push(`Jumbo reels (have ${get(IDS.jumbo)?.qty}, need ${j})`);
    if (get(IDS.core)?.qty < cores) short.push(`Cardboard cores (have ${get(IDS.core)?.qty}, need ${cores})`);
    if (get(IDS.wrapper)?.qty < wraps) short.push(`Poly wrappers (have ${get(IDS.wrapper)?.qty}, need ${wraps})`);
    if (short.length) return setMsg({ err: true, text: "Insufficient raw materials: " + short.join("; ") });

    const c = costBatch(inv, j, b);
    const fg = get(productId);
    const product = PRODUCTS.find((p) => p.id === productId).label;
    const ref = mkRef("BATCH");
    const newAvg = round2(((fg.qty * fg.unitCost) + c.total) / (fg.qty + b));

    const w = writeBatch(db);
    w.update(doc(db, "inventory", IDS.jumbo), { qty: increment(-j) });
    w.update(doc(db, "inventory", IDS.core), { qty: increment(-cores) });
    w.update(doc(db, "inventory", IDS.wrapper), { qty: increment(-wraps) });
    w.update(doc(db, "inventory", productId), { qty: increment(b), unitCost: newAvg });
    w.set(doc(collection(db, "batches")), {
      ts: Date.now(), ref, productId, product, jumbo: j, bales: b, scrapKg: s,
      materials: c.materials, total: c.total, unitCost: c.unit,
    });
    w.set(doc(collection(db, "ledger")), {
      ts: Date.now(), dept: "Manufacturing", ref,
      debit: "Finished Goods Inventory", credit: "Raw Materials & Factory Overhead", amount: c.total,
    });
    w.commit().catch((err) => setMsg({ err: true, text: err.message }));
    setMsg({ text: `${ref} logged: ${b} bales, unit cost ${fmt(c.unit)}, total ${fmt(c.total)}.` });
    setJumbo(""); setBales(""); setScrap("");
  };

  return (
    <div className="grid2">
      <div className="card">
        <h3><Cog size={18} /> Log Production Batch</h3>
        <form onSubmit={submit}>
          <label>Product</label>
          <select value={productId} onChange={(e) => setProductId(e.target.value)}>
            {PRODUCTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <label>Jumbo rolls used</label>
          <input type="number" min="1" value={jumbo} onChange={(e) => setJumbo(e.target.value)} />
          <label>Bales produced</label>
          <input type="number" min="1" value={bales} onChange={(e) => setBales(e.target.value)} />
          <label>Paper trim / scrap waste (kg)</label>
          <input type="number" min="0" step="0.1" value={scrap} onChange={(e) => setScrap(e.target.value)} />
          <div className="hint">
            BOM per bale: {CORES_PER_BALE} cores + {WRAPPERS_PER_BALE} wrapper. Labour &amp; overhead: {fmt(LABOUR_OVERHEAD)} per batch.
            {preview && <><br />Preview: total <b>{fmt(preview.total)}</b> | unit cost <b>{fmt(preview.unit)}</b></>}
          </div>
          <button className="btn primary" type="submit">Post batch</button>
        </form>
        {msg && <div className={`notice ${msg.err ? "err" : "ok"}`}>{msg.text}</div>}
      </div>

      <div className="card">
        <h3>Production Batches</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Batch</th><th>Product</th><th>Jumbo</th><th>Bales</th><th>Scrap kg</th><th>Total cost</th><th>Unit cost</th></tr></thead>
            <tbody>
              {[...data.batches].sort((a, z) => z.ts - a.ts).map((x) => (
                <tr key={x.id}>
                  <td>{fmtDate(x.ts)}</td><td>{x.ref}</td><td>{x.product}</td>
                  <td className="num">{x.jumbo}</td><td className="num">{x.bales}</td><td className="num">{x.scrapKg}</td>
                  <td className="num">{fmt(x.total)}</td><td className="num"><b>{fmt(x.unitCost)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
