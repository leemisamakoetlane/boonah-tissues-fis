import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { AlertTriangle, Banknote, Receipt, TrendingUp, Landmark } from "lucide-react";
import { CHANNELS, JUMBO_KG, WASTE_LIMIT } from "../utils/seedData";
import { fmt, sum } from "../utils/helpers";
import { computeStatements } from "../utils/accounting";

export default function Dashboard({ data }) {
  const { inventory, sales, batches } = data;

  // Same calculation as the Reports tab (income statement), so the figures always agree
  const { revenue, totalCosts: costs, netIncome: profit, margin, vat } = computeStatements(data);

  const channelData = CHANNELS.map((c) => ({
    channel: c,
    revenue: sum(sales.filter((s) => s.channel === c), "amount"),
  }));
  const costData = [...batches]
    .sort((a, b) => a.ts - b.ts)
    .map((b) => ({ batch: b.ref, unitCost: b.unitCost }));

  const lowStock = inventory.filter((i) => i.type === "raw" && i.qty < i.min);
  const wasteBatches = batches.filter((b) => b.jumbo > 0 && b.scrapKg / (b.jumbo * JUMBO_KG) > WASTE_LIMIT);

  return (
    <div>
      {(lowStock.length > 0 || wasteBatches.length > 0) && (
        <div className="alert">
          <AlertTriangle size={20} />
          <div>
            {lowStock.length > 0 && (
              <div><b>Low stock:</b> {lowStock.map((i) => `${i.name} (${i.qty} ${i.unit}, min ${i.min})`).join("; ")}</div>
            )}
            {wasteBatches.length > 0 && (
              <div><b>High wastage (&gt; {WASTE_LIMIT * 100}% scrap):</b> {wasteBatches.map((b) => `${b.ref} (${b.scrapKg} kg)`).join(", ")}</div>
            )}
          </div>
        </div>
      )}

      <div className="kpis">
        <Kpi icon={<Banknote />} label="Consolidated Revenue (LSL)" value={fmt(revenue)} sub="Net of VAT, all channels" />
        <Kpi icon={<Receipt />} label="Total Production & OpEx Costs (LSL)" value={fmt(costs)} sub="Cost of goods sold + operating expenses" />
        <Kpi icon={<TrendingUp />} label="Net Profit & Margin %" value={fmt(profit)} sub={`${margin.toFixed(1)}% margin`} tone={profit >= 0 ? "good" : "bad"} />
        <Kpi icon={<Landmark />} label="15% RSL VAT Payable (LSL)" value={fmt(vat)} sub="Output VAT on sales" />
      </div>

      <div className="grid2">
        <div className="card">
          <h3>Revenue by Channel (LSL)</h3>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={channelData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="channel" />
                <YAxis />
                <Tooltip formatter={(v) => fmt(v)} />
                <Bar dataKey="revenue" fill="#c2255c" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="card">
          <h3>Unit Cost per Bale (LSL) by Batch</h3>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={costData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="batch" />
                <YAxis domain={["auto", "auto"]} />
                <Tooltip formatter={(v) => fmt(v)} />
                <Line type="monotone" dataKey="unitCost" stroke="#364fc7" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub, tone }) {
  return (
    <div className={`kpi ${tone || ""}`}>
      <div className="kpi-icon">{icon}</div>
      <div>
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">{value}</div>
        <div className="kpi-sub">{sub}</div>
      </div>
    </div>
  );
}
