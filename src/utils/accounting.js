// Single source of truth for the financial statements.
// Used by BOTH the Reports tab and the Executive Dashboard so their figures always agree.
import { sum } from "./helpers";

export const ACCT = {
  RMI: "Raw Material Inventory", FGI: "Finished Goods Inventory", AP: "Accounts Payable",
  AR: "Accounts Receivable", CASH: "Cash/Bank", REV: "Sales Revenue & VAT Payable",
  OPEX: "Operating Expense", PROD: "Raw Materials & Factory Overhead", COGS: "Cost of Goods Sold",
};

export function computeStatements({ ledger = [], sales = [], batches = [], orders = [], inventory = [] }) {
  const A = ACCT;

  // ---- Trial balance (debit-positive) ----
  const tb = {};
  ledger.forEach((l) => {
    (tb[l.debit] ||= { dr: 0, cr: 0 }).dr += l.amount;
    (tb[l.credit] ||= { dr: 0, cr: 0 }).cr += l.amount;
  });
  const bal = (n) => (tb[n]?.dr || 0) - (tb[n]?.cr || 0);
  const tbRows = Object.keys(tb).sort().map((acc) => {
    const net = bal(acc);
    return { acc, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 };
  });
  const totDr = sum(tbRows, "debit"), totCr = sum(tbRows, "credit");

  // ---- Income statement ----
  const vat = sum(sales, "vat");                          // output VAT payable
  const revenue = -bal(A.REV) - vat;                      // net sales
  const materialsUsed = sum(batches, "materials");        // raw materials consumed
  const overheadAbsorbed = -bal(A.PROD) - materialsUsed;  // labour & overhead capitalised into stock

  // COGS = posted entries + derived cost for orders created before COGS posting existed
  const postedRefs = new Set(ledger.filter((l) => l.debit === A.COGS).map((l) => l.ref));
  const costOf = (id) => inventory.find((i) => i.id === id)?.unitCost || 0;
  const legacyCogs = orders
    .filter((o) => !postedRefs.has(`${o.ref} (COGS)`))
    .reduce((t, o) => t + o.qty * (o.unitCost ?? costOf(o.productId)), 0);
  const cogs = bal(A.COGS) + legacyCogs;

  const opex = bal(A.OPEX);
  const grossProfit = revenue - cogs;
  const netIncome = grossProfit - opex + overheadAbsorbed;
  const totalCosts = cogs + opex - overheadAbsorbed;      // revenue - totalCosts = netIncome
  const margin = revenue ? (netIncome / revenue) * 100 : 0;

  // ---- Balance sheet ----
  const cash = bal(A.CASH);
  const ar = bal(A.AR);
  const rawInv = bal(A.RMI) - materialsUsed;
  const fgInv = bal(A.FGI) - legacyCogs;
  const assets = cash + ar + rawInv + fgInv;
  const ap = -bal(A.AP);
  const liabilities = ap + vat;
  const equity = netIncome;

  return {
    tbRows, totDr, totCr, tbOk: Math.abs(totDr - totCr) < 0.01,
    vat, revenue, overheadAbsorbed, legacyCogs, cogs, opex, grossProfit, netIncome, totalCosts, margin,
    cash, ar, rawInv, fgInv, assets, ap, liabilities, equity,
    bsOk: Math.abs(assets - (liabilities + equity)) < 0.01,
  };
}
