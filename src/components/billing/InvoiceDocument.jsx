import React from "react";
import { DEFAULT_LAB_PROFILE } from "../../constants";
import { patientName } from "../../utils/helpers";
import "./InvoiceDocument.css";

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function belowThousand(n) {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const restWords =
    rest < 20
      ? ONES[rest]
      : `${TENS[Math.floor(rest / 10)]} ${ONES[rest % 10]}`.trim();
  return [hundred ? `${ONES[hundred]} Hundred` : "", restWords]
    .filter(Boolean)
    .join(" ");
}

// Indian numbering: crore, lakh, thousand.
export function amountInWords(amount) {
  const rupees = Math.floor(Math.max(0, Number(amount) || 0));
  const paise = Math.round(((Number(amount) || 0) - rupees) * 100);
  if (!rupees && !paise) return "Zero Rupees Only";
  const parts = [];
  let n = rupees;
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowThousand(lakh)} Lakh`);
  if (thousand) parts.push(`${belowThousand(thousand)} Thousand`);
  if (n) parts.push(belowThousand(n));
  const words = parts.join(" ") + " Rupees";
  return (
    (paise ? `${words} and ${belowThousand(paise)} Paise` : words) + " Only"
  );
}

export default function InvoiceDocument({ report, patient, labProfile = {} }) {
  if (!report) return null;

  const rawTests = report.tests || [];

  // Authoritative line items:
  // 1. If report has bookedServices, use them (1 line item per booked service or panel)
  // 2. Else if report has invoice.itemSnapshots, use them
  // 3. Else fallback to report.tests with explicit test rates
  const lineItems =
    Array.isArray(report.bookedServices) && report.bookedServices.length > 0
      ? report.bookedServices.map((s) => ({
          name: s.name,
          rate: Number(
            s.rateSnapshot != null
              ? s.rateSnapshot
              : s.name?.toLowerCase() === "hemoglobin"
                ? 500
                : 0,
          ),
          testType: s.testType,
        }))
      : Array.isArray(report.invoice?.itemSnapshots) &&
          report.invoice.itemSnapshots.length > 0
        ? report.invoice.itemSnapshots.map((s) => ({
            name: s.testName,
            rate: Number(
              s.rate != null
                ? s.rate
                : s.testName?.toLowerCase() === "hemoglobin"
                  ? 500
                  : 0,
            ),
            testType: s.testType,
          }))
        : rawTests.map((t) => ({
            name: t.name,
            rate: Number(
              t.rate != null
                ? t.rate
                : t.rateSnapshot != null
                  ? t.rateSnapshot
                  : t.name?.toLowerCase() === "hemoglobin"
                    ? 500
                    : 0,
            ),
            testType: t.testType,
          }));

  const computedSubtotal = lineItems.reduce(
    (sum, item) => sum + Number(item.rate || 0),
    0,
  );
  const fee = computedSubtotal > 0 ? computedSubtotal : Number(report.fee || 0);
  const discount = Number(report.discount || 0);
  const paid = Number(report.paid || 0);
  const netFee = Math.max(0, fee - discount);
  const due = Math.max(0, netFee - paid);
  const invoiceNo =
    report.invoice?.invoiceNumber ||
    `CPC/INV/${String(report.number || "")
      .replace(/\D/g, "")
      .padStart(4, "0")}`;
  const labPhones =
    labProfile.phones && labProfile.phones.length
      ? labProfile.phones.join(", ")
      : "8881403017";
  const labEmail = labProfile.email || "palm84869@gmail.com";
  const labAddress = labProfile.address || DEFAULT_LAB_PROFILE.address;
  const labName = String(labProfile.name || "Crown Pathology Center")
    .replace(/\s*\(CPC\)\s*$/i, "")
    .toUpperCase();

  const PAGE_SIZE = 12;
  const chunks = [];
  for (let i = 0; i < lineItems.length; i += PAGE_SIZE) {
    chunks.push(lineItems.slice(i, i + PAGE_SIZE));
  }
  if (!chunks.length) chunks.push([]);

  const ageUnit = String(patient?.ageUnit || "Years");
  const shortUnit = /^y/i.test(ageUnit)
    ? "Y"
    : /^m/i.test(ageUnit)
      ? "M"
      : /^d/i.test(ageUnit)
        ? "D"
        : ageUnit;

  return (
    <div className="invoice-stack crown-invoice">
      {chunks.map((chunk, index) => {
        const isLast = index === chunks.length - 1;
        return (
          <article
            key={index}
            className={`invoice-document ${index === 0 ? "first-page" : "continuation-page"}`}
          >
            <img
              className="crown-invoice-art"
              src={`${import.meta.env.BASE_URL}org_ltterhead.jpeg`}
              alt=""
              aria-hidden="true"
            />
            <address className="crown-letterhead-contact">
              {/* Cover the JPEG's sample contacts even when print backgrounds are disabled. */}
              <svg
                aria-hidden="true"
                style={{
                  position: "absolute",
                  inset: 0,
                  zIndex: -1,
                  width: "100%",
                  height: "31mm",
                }}
              >
                <rect width="100%" height="100%" fill="white" />
              </svg>
              <span>
                <i aria-hidden="true">☎</i>
                {labPhones}
              </span>
              <span>
                <i aria-hidden="true">✉</i>
                {labEmail}
              </span>
              <span>
                <i aria-hidden="true">⌖</i>
                {labAddress}
              </span>
            </address>

            <div className="crown-invoice-body">
              <section className="crown-bill-lab">
                {/* <div>
                  <b>{labName}</b>
                  <span>{labAddress}</span>
                  <span>Tel : {labPhones}</span>
                  <span>Email : {labEmail.toUpperCase()}</span>
                </div> */}
                <div className="crown-bill-title">
                  {/* <strong>BILL / MONEY RECEIPT</strong> */}
                  <span>
                    <b> Bill No :{invoiceNo}</b>
                  </span>
                  <span>
                    <b>
                      {" "}
                      Bill Date :{" "}
                      {report.createdOn || report.registeredOn || "—"}
                    </b>
                  </span>
                  {chunks.length > 1 && (
                    <span>
                      Page {index + 1} Of {chunks.length}
                    </span>
                  )}
                </div>
              </section>

              <section className="crown-bill-patient">
                <div>
                  <p>
                    <b>Name</b>
                    <span>
                      :{" "}
                      <strong>
                        {(patientName(patient) || "—").toUpperCase()}
                      </strong>
                    </span>
                  </p>
                  <p>
                    <b>Reg No</b>
                    <span>: {report.number}</span>
                  </p>
                  <p>
                    <b>Patient ID</b>
                    <span>: {patient?.id || report.patientId}</span>
                  </p>
                  <p>
                    <b>Mobile No</b>
                    <span>: {patient?.mobile || "—"}</span>
                  </p>
                </div>
                <div>
                  <p>
                    <b>Age/Gender</b>
                    <span>
                      : {patient?.age ?? "—"} {shortUnit}/
                      {String(patient?.gender || "—").toUpperCase()}
                    </span>
                  </p>
                  <p>
                    <b>Referred By</b>
                    <span>
                      : {String(patient?.reference || "Self").toUpperCase()}
                    </span>
                  </p>
                  <p>
                    <b>Payment Mode</b>
                    <span>: {report.paymentMethod || "Cash"}</span>
                  </p>
                  <p>
                    <b>Status</b>
                    <span>
                      :{" "}
                      {due ? (
                        <em className="invoice-status due">BALANCE DUE</em>
                      ) : (
                        "Paid"
                      )}
                    </span>
                  </p>
                </div>
              </section>

              <table className="invoice-table crown-bill-table">
                <thead>
                  <tr>
                    <th>S.No.</th>
                    <th>Test / Investigation</th>
                    <th>Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {chunk.map((item, itemIdx) => {
                    const globalIdx = index * PAGE_SIZE + itemIdx;
                    return (
                      <tr key={`${item.name}-${globalIdx}`}>
                        <td>{globalIdx + 1}</td>
                        <td>{String(item.name || "").toUpperCase()}</td>
                        <td>{Number(item.rate || 0).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {isLast && (
                <div className="crown-bill-bottom">
                  <div className="crown-bill-words">
                    <b>Amount in words</b>
                    <span>{amountInWords(netFee)}</span>
                    <small>
                      Received with thanks from{" "}
                      {(patientName(patient) || "the patient").toUpperCase()}.
                    </small>
                  </div>
                  <section className="invoice-summary crown-bill-summary">
                    <p>
                      <span>Total Amount</span>
                      <b>₹{fee.toFixed(2)}</b>
                    </p>
                    <p>
                      <span>Discount</span>
                      <b>₹{discount.toFixed(2)}</b>
                    </p>
                    <p className="grand">
                      <span>Net Amount</span>
                      <b>₹{netFee.toFixed(2)}</b>
                    </p>
                    <p>
                      <span>Amount Paid</span>
                      <b>₹{paid.toFixed(2)}</b>
                    </p>
                    <p className="balance">
                      <span>Balance Due</span>
                      <b>₹{due.toFixed(2)}</b>
                    </p>
                  </section>
                </div>
              )}
            </div>

            {isLast && (
              <footer className="crown-bill-foot">
                <div>
                  <b>Thank you for choosing Crown Pathology Center.</b>
                  <span>
                    This is a computer-generated bill. Please keep it for
                    collecting your report.
                  </span>
                </div>
                <div className="crown-bill-sign">
                  <span />
                  <b>Authorised Signatory</b>
                </div>
              </footer>
            )}
          </article>
        );
      })}
    </div>
  );
}
