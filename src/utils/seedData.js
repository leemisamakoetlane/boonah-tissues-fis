import { collection, doc, getDocs, writeBatch } from "firebase/firestore";
import { round2 } from "./helpers";

// ---------- Business constants ----------
export const VAT_RATE = 0.15;            // 15% VAT (Revenue Services Lesotho)
export const LABOUR_OVERHEAD = 650;      // LSL per batch
export const CORES_PER_BALE = 48;        // one core per roll
export const WRAPPERS_PER_BALE = 1;
export const JUMBO_KG = 800;             // DEMO ASSUMPTION: kg per jumbo reel, used only for the wastage alert
export const WASTE_LIMIT = 0.05;         // alert if scrap > 5% of paper used

export const IDS = {
  jumbo: "raw-jumbo", core: "raw-core", wrapper: "raw-wrapper",
  fg2: "fg-2ply", fg1: "fg-1ply",
};
export const COLLECTIONS = ["inventory", "ledger", "batches", "sales", "orders", "expenses"];
export const CHANNELS = ["Aronium POS", "Odoo Wholesale", "Direct B2B"];
export const SUPPLIERS = ["Sappi Paper SA", "Maseru Packaging Ltd"];
export const CLIENTS = ["Pick n Pay Maseru", "Mohale's Hoek Wholesalers", "Leribe High School"];
export const EXPENSE_TYPES = ["LEC Electricity", "Delivery Diesel", "Factory Wages", "Machine Maintenance"];
export const DEPARTMENTS = ["Procurement", "Manufacturing", "Sales", "Finance"];

export const ROLES = {
  executive:   { label: "Executive / Owner",   tabs: ["dashboard", "procurement", "manufacturing", "sales", "finance", "reports"] },
  procurement: { label: "Procurement Officer", tabs: ["dashboard", "procurement"] },
  factory:     { label: "Factory Supervisor",  tabs: ["dashboard", "manufacturing"] },
  sales:       { label: "Sales Officer",       tabs: ["dashboard", "sales"] },
  accountant:  { label: "Accountant",          tabs: ["dashboard", "finance", "reports"] },
};

// Cost of one production batch from current inventory unit costs
export function costBatch(inv, jumbo, bales) {
  const cost = (id) => inv.find((i) => i.id === id)?.unitCost ?? 0;
  const jumboCost = jumbo * cost(IDS.jumbo);
  const coreCost = bales * CORES_PER_BALE * cost(IDS.core);
  const wrapCost = bales * WRAPPERS_PER_BALE * cost(IDS.wrapper);
  const materials = round2(jumboCost + coreCost + wrapCost);
  const total = round2(materials + LABOUR_OVERHEAD);
  return { materials, total, unit: bales > 0 ? round2(total / bales) : 0 };
}

// ---------- Seed / reset ----------
export async function seedDemoData(db) {
  const ops = [];
  let n = 0;
  const day = 86400000, now = Date.now();
  const add = (col, id, data) => ops.push([doc(db, col, id), data]);
  const led = (ago, dept, ref, debit, credit, amount) =>
    add("ledger", `seed-${String(++n).padStart(3, "0")}`,
      { ts: now - ago * day, dept, ref, debit, credit, amount: round2(amount) });

  const raw = { jumbo: 1450, core: 0.8, wrapper: 2.5 };
  const inv = [
    { id: IDS.jumbo,   name: "Jumbo Tissue Reels", type: "raw", unit: "reel",  unitCost: raw.jumbo,   qty: 12,   min: 15 },
    { id: IDS.core,    name: "Cardboard Cores",    type: "raw", unit: "core",  unitCost: raw.core,    qty: 4200, min: 1500 },
    { id: IDS.wrapper, name: "Poly Wrappers",      type: "raw", unit: "pc",    unitCost: raw.wrapper, qty: 520,  min: 300 },
    { id: IDS.fg2, name: "2-Ply Toilet Tissue 48-Roll Bale", type: "fg", unit: "bale", unitCost: 202.15, price: 285, qty: 85, min: 20 },
    { id: IDS.fg1, name: "1-Ply Toilet Tissue 48-Roll Bale", type: "fg", unit: "bale", unitCost: 165.9,  price: 220, qty: 60, min: 20 },
  ];
  inv.forEach(({ id, ...d }) => add("inventory", id, d));

  // Procurement receipts
  led(12, "Procurement", "GRN-1001", "Raw Material Inventory", "Accounts Payable", 20 * raw.jumbo);
  led(9,  "Procurement", "GRN-1002", "Raw Material Inventory", "Accounts Payable", 3000 * raw.core);
  led(8,  "Procurement", "GRN-1003", "Raw Material Inventory", "Accounts Payable", 400 * raw.wrapper);

  // Production batches [daysAgo, productId, name, jumbo, bales, scrapKg]
  const seedBatches = [
    [11, IDS.fg2, "2-Ply 48-Roll Bale", 4, 40, 95],
    [9,  IDS.fg1, "1-Ply 48-Roll Bale", 3, 40, 80],
    [7,  IDS.fg2, "2-Ply 48-Roll Bale", 4, 42, 110],
    [5,  IDS.fg1, "1-Ply 48-Roll Bale", 3, 41, 105],
    [3,  IDS.fg2, "2-Ply 48-Roll Bale", 4, 38, 190],
    [1,  IDS.fg2, "2-Ply 48-Roll Bale", 4, 44, 90],
  ];
  seedBatches.forEach(([ago, productId, product, jumbo, bales, scrapKg], i) => {
    const c = costBatch(inv, jumbo, bales);
    const ref = `BATCH-${2001 + i}`;
    add("batches", `seed-batch-${i + 1}`, {
      ts: now - ago * day, ref, productId, product, jumbo, bales, scrapKg,
      materials: c.materials, total: c.total, unitCost: c.unit,
    });
    led(ago, "Manufacturing", ref, "Finished Goods Inventory", "Raw Materials & Factory Overhead", c.total);
  });

  // Sales feed (POS + wholesale) - amounts are net of VAT
  const feed = [
    [10, "Aronium POS", "Retail counter sales", 3850],
    [8,  "Aronium POS", "Retail counter sales", 4620],
    [6,  "Aronium POS", "Retail counter sales", 5210],
    [4,  "Aronium POS", "Retail counter sales", 4480],
    [2,  "Aronium POS", "Retail counter sales", 6035],
    [9,  "Odoo Wholesale", "Wholesale invoice INV/2026/0041", 14250],
    [5,  "Odoo Wholesale", "Wholesale invoice INV/2026/0042", 11400],
  ];
  feed.forEach(([ago, channel, description, amount], i) => {
    const vat = round2(amount * VAT_RATE);
    add("sales", `seed-sale-${i + 1}`, { ts: now - ago * day, channel, description, amount, vat });
    led(ago, "Sales", `${channel === "Aronium POS" ? "POS" : "ODOO"}-${3001 + i}`,
      "Cash/Bank", "Sales Revenue & VAT Payable", amount + vat);
  });

  // Direct B2B orders
  const orders = [
    [7, "Pick n Pay Maseru", IDS.fg2, "2-Ply Toilet Tissue 48-Roll Bale", 20, 285],
    [4, "Mohale's Hoek Wholesalers", IDS.fg1, "1-Ply Toilet Tissue 48-Roll Bale", 30, 220],
    [2, "Leribe High School", IDS.fg2, "2-Ply Toilet Tissue 48-Roll Bale", 10, 285],
  ];
  orders.forEach(([ago, client, productId, productName, qty, price], i) => {
    const subtotal = qty * price, vat = round2(subtotal * VAT_RATE), total = round2(subtotal + vat);
    const ref = `SO-${4001 + i}`;
    const uc = inv.find((x) => x.id === productId).unitCost;
    add("orders", `seed-order-${i + 1}`, { ts: now - ago * day, ref, client, productId, productName, qty, price, unitCost: uc, subtotal, vat, total });
    add("sales", `seed-b2b-${i + 1}`, { ts: now - ago * day, channel: "Direct B2B", description: `${ref} - ${client}`, amount: subtotal, vat });
    led(ago, "Sales", ref, "Accounts Receivable", "Sales Revenue & VAT Payable", total);
    led(ago, "Sales", `${ref} (COGS)`, "Cost of Goods Sold", "Finished Goods Inventory", qty * uc);
  });

  // Operating expenses
  const exps = [
    [10, "LEC Electricity", "Monthly electricity", 2850],
    [8,  "Factory Wages", "Weekly wages", 6200],
    [6,  "Delivery Diesel", "Delivery run - Leribe", 1380],
    [3,  "Machine Maintenance", "Rewinder service", 1950],
    [1,  "Factory Wages", "Weekly wages", 6200],
  ];
  exps.forEach(([ago, category, description, amount], i) => {
    const ref = `EXP-${5001 + i}`;
    add("expenses", `seed-exp-${i + 1}`, { ts: now - ago * day, ref, category, description, amount });
    led(ago, "Finance", ref, "Operating Expense", "Cash/Bank", amount);
  });

  for (let i = 0; i < ops.length; i += 400) {
    const b = writeBatch(db);
    ops.slice(i, i + 400).forEach(([ref, data]) => b.set(ref, data));
    await b.commit();
  }
}

export async function resetDemoData(db) {
  for (const name of COLLECTIONS) {
    const snap = await getDocs(collection(db, name));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const b = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
      await b.commit();
    }
  }
  await seedDemoData(db);
}
