import { Printer, Scale } from "lucide-react";
import { fmt } from "../utils/helpers";
import { computeStatements } from "../utils/accounting";

// All statements are derived from the immutable ledger (plus the sales/batches/orders collections for splits).
export default function Reports({ data }) {
  const { ledger } = data;
  const {
    tbRows, totDr, totCr, tbOk, vat, revenue, overheadAbsorbed, legacyCogs, cogs, opex, grossProfit, netIncome,
    cash, ar, rawInv, fgInv, assets, ap, liabilities, equity, bsOk,
  } = computeStatements(data);

  const Row = ({ label, value, bold, indent }) => (
    <tr className={bold ? "total-row" : ""}>
      <td style={{ paddingLeft: indent ? 24 : undefined }}>{label}</td>
      <td className="num">{fmt(value)}</td>
    </tr>
  );

  return (
    <div>
      <div className="filters no-print">
        <button className="btn small" onClick={() => window.print()}><Printer size={15} /> Print / Save as PDF</button>
        <span className="muted">Generated from the immutable ledger, {ledger.length} entries.</span>
      </div>

      <div className="grid2">
        <div className="card">
          <h3><Scale size={18} /> Trial Balance</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead>
              <tbody>
                {tbRows.map((r) => (
                  <tr key={r.acc}>
                    <td>{r.acc}</td>
                    <td className="num">{r.debit ? fmt(r.debit) : ""}</td>
                    <td className="num">{r.credit ? fmt(r.credit) : ""}</td>
                  </tr>
                ))}
                <tr className="total-row"><td>Total</td><td className="num">{fmt(totDr)}</td><td className="num">{fmt(totCr)}</td></tr>
              </tbody>
            </table>
          </div>
          <div className={`notice ${tbOk ? "ok" : "err"}`}>{tbOk ? "Debits equal credits: ledger is balanced." : "Ledger is out of balance."}</div>
        </div>

        <div className="card">
          <h3>Income Statement</h3>
          <div className="table-wrap">
            <table>
              <tbody>
                <Row label="Sales revenue (net of VAT)" value={revenue} />
                <Row label="Less: Cost of goods sold" value={-cogs} indent />
                <Row label="Gross profit" value={grossProfit} bold />
                <Row label="Less: Operating expenses" value={-opex} indent />
                <Row label="Add: Factory labour & overhead absorbed into stock" value={overheadAbsorbed} indent />
                <Row label="Net profit" value={netIncome} bold />
              </tbody>
            </table>
          </div>
          <p className="muted">
            Cost of goods sold is recorded for direct B2B orders only. Aronium and Odoo CSV rows carry no product detail,
            so their cost is not matched.
            {legacyCogs > 0 && ` Includes ${fmt(legacyCogs)} derived at average cost for orders created before cost of sales was posted.`}
          </p>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h3>Balance Sheet</h3>
          <div className="table-wrap">
            <table>
              <tbody>
                <tr><th colSpan={2}>Assets</th></tr>
                <Row label="Cash/Bank" value={cash} indent />
                <Row label="Accounts receivable" value={ar} indent />
                <Row label="Raw material inventory" value={rawInv} indent />
                <Row label="Finished goods inventory" value={fgInv} indent />
                <Row label="Total assets" value={assets} bold />
                <tr><th colSpan={2}>Liabilities</th></tr>
                <Row label="Accounts payable" value={ap} indent />
                <Row label="VAT payable (15% RSL)" value={vat} indent />
                <Row label="Total liabilities" value={liabilities} bold />
                <tr><th colSpan={2}>Equity</th></tr>
                <Row label="Retained earnings (current profit)" value={equity} indent />
                <Row label="Total liabilities and equity" value={liabilities + equity} bold />
              </tbody>
            </table>
          </div>
          <div className={`notice ${bsOk ? "ok" : "err"}`}>{bsOk ? "Assets equal liabilities plus equity." : "Balance sheet does not balance."}</div>
        </div>

        <div className="card">
          <h3>VAT Summary (15%, Revenue Services Lesotho)</h3>
          <div className="table-wrap">
            <table>
              <tbody>
                <Row label="Net taxable sales" value={revenue} />
                <Row label="Output VAT collected / payable" value={vat} bold />
              </tbody>
            </table>
          </div>
          <p className="muted">Input VAT on purchases is not tracked in this prototype, so the figure shown is output VAT only.</p>
          <p className="muted">The Executive Dashboard uses the same calculation, so its profit and VAT figures match this page.</p>
        </div>
      </div>
    </div>
  );
}
