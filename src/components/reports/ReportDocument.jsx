import {
  isInterpretation,
  interpretationText,
} from "../../utils/interpretations";
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { patientName, date } from "../../utils/helpers";
import { planReportPages, splitReportPage } from "../../utils/reportPagination";
import { headingsAt } from "../../utils/reportHeadings";
import {
  isAbnormalResult,
  resolveReferenceRange,
} from "../../utils/genderReferenceRanges";
import { DoctorSignature } from "../common/Icons";
import { getResultFlag } from "../../utils/referenceRange";
import ReportBarcode from "./ReportBarcode";
import WidalReportSection from "./WidalReportSection";
import "./ReportDocument.css";

const letterheadUrl = `${import.meta.env.BASE_URL}org_ltterhead.jpeg`;

function ContactIcon({ offset }) {
  // Show only the original icon from the A4 letterhead.
  return (
    <span className="report-contact-icon" aria-hidden="true">
      <img src={letterheadUrl} alt="" style={{ top: offset }} />
    </span>
  );
}

const reportTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatReportedOn({ reportedOn, finalisedAt }) {
  const value = String(reportedOn || date()).trim();
  const reportedDate = value.replace(
    /^(\d{2})\/(\d{2})\/(\d{4})\b/,
    "$1-$2-$3",
  );
  if (!finalisedAt || /\d{1,2}:\d{2}/.test(value)) return reportedDate;

  const timestamp = new Date(finalisedAt);
  if (Number.isNaN(timestamp.getTime())) return reportedDate;

  return `${reportedDate}, ${reportTimeFormat.format(timestamp)}`;
}

function formatPatientCardValue(value) {
  return String(value ?? "")
    .split(/([0-9]+)/)
    .map((part, index) =>
      index % 2 === 0 ? (
        part
      ) : (
        <span className="patient-card-digits" key={index}>
          {part}
        </span>
      ),
    );
}

function formatReportPatientName(patient) {
  return patientName({
    ...patient,
    name: String(patient.name ?? "")
      .toLowerCase()
      .replace(/(^|[\s-])\p{L}/gu, (initial) => initial.toUpperCase()),
  });
}

function resultFlagLabel(value, range, abnormal, patient) {
  if (!abnormal) return "";
  const flag = getResultFlag(value, range, true, patient?.gender);
  return flag === "H" || flag === "L" ? "" : "Abnormal";
}

function reportMethod(test) {
  const method = String(test.method || "").trim();
  return method && !/^sample-collection:/i.test(method) ? method : "";
}

function ageGender(patient) {
  const unit = String(patient.ageUnit || "Years").trim();
  const shortUnit = /^y/i.test(unit)
    ? "Y"
    : /^m/i.test(unit)
      ? "M"
      : /^d/i.test(unit)
        ? "D"
        : unit;
  return `${patient.age ?? ""} ${shortUnit}/${String(patient.gender || "").toUpperCase()}`.trim();
}

export default function ReportDocument({
  report,
  testGroups,
  patient,
  withoutLetterhead = false,
  pdfExport = false,
}) {
  const stackRef = useRef(null);
  // Letterhead mode is decorative only: both print formats reserve the same
  // report area, so changing it must not repaginate the same parameters.
  const initial = useMemo(
    () => planReportPages(report || {}, testGroups),
    [report, testGroups, patient?.gender, patient?.age, patient?.ageUnit],
  );
  const [layout, setLayout] = useState(null);
  const measured = layout?.initial === initial ? layout : null;
  const pages = measured?.pages || initial;

  useEffect(() => {
    let mounted = true;
    document.fonts?.ready.then(() => {
      if (mounted) setLayout(null);
    });
    const reflow = () => setLayout(null);
    window.addEventListener("resize", reflow);
    return () => {
      mounted = false;
      window.removeEventListener("resize", reflow);
    };
  }, [initial]);

  useLayoutEffect(() => {
    if (!stackRef.current || measured?.ready) return;
    const sheets = Array.from(
      stackRef.current.querySelectorAll(".report-paper"),
    );
    const overflowingPages = sheets.flatMap((sheet, index) => {
      const table =
        sheet.querySelector(".crown-specimen") ||
        sheet.querySelector(".report-table");
      const end = sheet.querySelector(".report-end");
      const signature = sheet.querySelector(".signature");
      const footerTop = Math.min(
        signature.getBoundingClientRect().top,
        end?.getBoundingClientRect().top ?? Infinity,
      );
      return table.getBoundingClientRect().bottom > footerTop - 4
        ? [index]
        : [];
    });
    if (!overflowingPages.length) {
      setLayout({ initial, pages, ready: true });
      return;
    }
    const next = overflowingPages.reduceRight(
      (plan, index) => splitReportPage(plan, index),
      pages,
    );
    if (next === pages) {
      setLayout({ initial, pages, ready: true, overflow: true });
      return;
    }
    const frame = requestAnimationFrame(() =>
      setLayout({ initial, pages: next }),
    );
    return () => cancelAnimationFrame(frame);
  }, [initial, measured, pages]);

  if (!report || !patient) return null;

  const reportStatus =
    String(report.status || "").toLowerCase() === "final"
      ? report.isPartial
        ? "PARTIAL REPORT"
        : "Final"
      : report.status || "Final";
  const specimen = report.sampleType || patient.sampleType || "";

  return (
    <div
      ref={stackRef}
      data-pagination-state={
        measured?.overflow
          ? "overflow"
          : measured?.ready
            ? "ready"
            : "measuring"
      }
      className={`report-stack crown-report ${withoutLetterhead ? "without-letterhead" : ""} ${pdfExport ? "pdf-export" : ""}`}
    >
      {pages.map((chunk, index) => {
        const last = index === pages.length - 1;
        const continued =
          index > 0 && pages[index - 1].sectionIndex === chunk.sectionIndex;
        const isTestStart = !continued;
        const department = String(chunk.department || "").trim();
        const notesOnly =
          chunk.rows.length > 0 &&
          chunk.rows.every((entry) => isInterpretation(entry.row));
        return (
          <article
            key={index}
            className={`report-paper ${isTestStart ? "first-page" : "continuation-page"}`}
          >
            <div className="report-art" aria-hidden="true">
              <img
                className="report-letterhead-image"
                src={letterheadUrl}
                alt=""
              />
            </div>
            <img
              className="report-watermark"
              src={`${import.meta.env.BASE_URL}crown-report-watermark.png`}
              alt=""
            />
            <address className="report-contact-details">
              <svg aria-hidden="true" width="100%" height="100%">
                <rect width="100%" height="100%" fill="white" />
              </svg>
              <ContactIcon offset="-17.75mm" />
              <span>6388417997, 8881403017</span>
              <ContactIcon offset="-23.5mm" />
              <span>PALM84869@GMAIL.COM</span>
              <ContactIcon offset="-35mm" />
              <span>
                Sector 16, Vridavan Road, Ishwari kheda opp durga mandir near
                kalendi park S.G.P.G.I., Lucknow Uttar Pradesh - 226929
              </span>
            </address>
            <div className="report-content">
              {isTestStart ? (
                <section className="crown-patient-block">
                  <div className="crown-patient-col">
                    <p>
                      <b>Name</b>
                      <span>
                        :{" "}
                        <strong className="report-patient-name">
                          {formatReportPatientName(patient).toUpperCase()}
                        </strong>
                      </span>
                    </p>
                    <p>
                      <b>Reg No</b>
                      <span>: {report.number}</span>
                    </p>
                    <p>
                      <b>Patient ID</b>
                      <span>: {patient.id}</span>
                    </p>
                    <p>
                      <b>Sample Coll Dt</b>
                      <span>
                        :{" "}
                        {formatPatientCardValue(
                          report.collectedOn || patient.collectedOn || "—",
                        )}
                      </span>
                    </p>
                    <p>
                      <b>Report Status</b>
                      <span>
                        : <strong>{reportStatus}</strong>
                      </span>
                    </p>
                  </div>
                  <div className="crown-patient-col">
                    <p>
                      <b>Age/Gender</b>
                      <span>: {ageGender(patient)}</span>
                    </p>
                    <p>
                      <b>Reg Date</b>
                      <span>
                        :{" "}
                        {formatPatientCardValue(
                          report.registeredOn || patient.registeredOn || "—",
                        )}
                      </span>
                    </p>
                    <p>
                      <b>Reported Date</b>
                      <span>
                        : {formatPatientCardValue(formatReportedOn(report))}
                      </span>
                    </p>
                    <p>
                      <b>Referred By</b>
                      <span>
                        : {String(patient.reference || "Self").toUpperCase()}
                      </span>
                    </p>
                    <ReportBarcode reportNumber={report.number} />
                  </div>
                </section>
              ) : (
                <div className="continuation-title">
                  <b>
                    {report.isPartial && "PARTIAL REPORT | "}Reg No :{" "}
                    {report.number} ·{" "}
                    <span className="report-patient-name">
                      {formatReportPatientName(patient).toUpperCase()}
                    </span>{" "}
                    ({patient.id})
                  </b>
                </div>
              )}
              {department && (
                <div className="report-department-heading">
                  {department.toUpperCase()}
                </div>
              )}
              {chunk.widalResult ? (
                <WidalReportSection result={chunk.widalResult} />
              ) : (
                <>
                  <table className="report-table crown-table">
                    <thead>
                      <tr>
                        {notesOnly ? (
                          <>
                            <th>Parameter</th>
                            <th colSpan={3}>Remark</th>
                          </>
                        ) : (
                          <>
                            <th>Tests</th>
                            <th>Results</th>
                            <th>Biological Reference Range</th>
                            <th>Units</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {chunk.rows.map(
                        (
                          { row: test, key, continuation, fragment },
                          rowIndex,
                        ) => {
                          const headings = headingsAt(chunk.rows, rowIndex);
                          if (isInterpretation(test))
                            return (
                              <React.Fragment key={key}>
                                {headings.map((heading, depth) => (
                                  <tr className="crown-panel-row" key={depth}>
                                    <td colSpan={4}>{heading}</td>
                                  </tr>
                                ))}
                                <tr
                                  className="report-interpretation"
                                  data-report-item-id={
                                    continuation ? undefined : test.reportItemId
                                  }
                                >
                                  <td
                                    style={{
                                      verticalAlign: "top",
                                      overflowWrap: "anywhere",
                                    }}
                                  >
                                    <strong>
                                      {test.name}
                                      {continuation && " (Continued)"}
                                    </strong>
                                  </td>
                                  <td
                                    colSpan={3}
                                    style={{
                                      verticalAlign: "top",
                                      textAlign: "left",
                                    }}
                                  >
                                    <div
                                      style={{
                                        whiteSpace: "pre-wrap",
                                        overflowWrap: "anywhere",
                                        lineHeight: 1.35,
                                      }}
                                    >
                                      {fragment ?? interpretationText(test)}
                                    </div>
                                  </td>
                                </tr>
                              </React.Fragment>
                            );
                          const rawDisplay = test.resultDisplay;
                          const hasDisplay =
                            rawDisplay !== undefined &&
                            rawDisplay !== null &&
                            String(rawDisplay).trim() !== "";
                          const observed = continuation
                            ? (rawDisplay ?? "")
                            : hasDisplay
                              ? rawDisplay
                              : (test.value ?? "");
                          const hasObserved =
                            observed !== undefined &&
                            observed !== null &&
                            String(observed).trim() !== "";
                          const abnormal =
                            !continuation &&
                            isAbnormalResult(test, { patient, report });
                          const referenceRange = continuation
                            ? ""
                            : resolveReferenceRange(test, { patient, report })
                                .range;
                          const flag = continuation
                            ? ""
                            : resultFlagLabel(
                                observed,
                                referenceRange,
                                abnormal,
                                patient,
                              );
                          const method = continuation ? "" : reportMethod(test);
                          const narrative =
                            test.testType === "document" ||
                            test.inputType === "multiline" ||
                            test.resultConfig?.control === "document" ||
                            String(observed ?? "").length > 200;
                          return (
                            <React.Fragment key={key}>
                              {headings.map((heading, depth) => (
                                <tr className="crown-panel-row" key={depth}>
                                  <td colSpan={4}>{heading}</td>
                                </tr>
                              ))}
                              <tr
                                data-report-item-id={
                                  continuation ? undefined : test.reportItemId
                                }
                                className={abnormal ? "out-of-range" : ""}
                              >
                                <td>
                                  <span className="report-test-name">
                                    {(
                                      test.name || "Investigation"
                                    ).toUpperCase()}
                                    {continuation ? " (Continued)" : ""}
                                  </span>
                                  {method && (
                                    <small className="crown-method">
                                      METHOD : {method.toUpperCase()}
                                    </small>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className={`report-observed${abnormal ? " is-out-of-range" : ""}`}
                                  >
                                    {!narrative && (
                                      <b className="report-observed-value">
                                        {hasObserved
                                          ? observed
                                          : continuation
                                            ? ""
                                            : "—"}
                                      </b>
                                    )}
                                  </span>
                                </td>
                                <td>
                                  {flag && <b className="crown-flag">{flag}</b>}
                                  <span className="crown-range">
                                    {referenceRange}
                                  </span>
                                </td>
                                <td>{continuation ? "" : test.unit}</td>
                              </tr>
                              {((narrative && hasObserved) || test.remark) && (
                                <tr className="report-narrative-row">
                                  <td colSpan="4">
                                    {narrative && hasObserved && (
                                      <div>{observed}</div>
                                    )}
                                    {test.remark && (
                                      <small className="report-row-remark">
                                        {test.remark}
                                      </small>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        },
                      )}
                    </tbody>
                  </table>
                  {specimen &&
                    (!pages[index + 1] ||
                      pages[index + 1].sectionIndex !== chunk.sectionIndex) && (
                      <div className="crown-specimen">
                        <b>Specimen:</b>
                        <span>{String(specimen).toUpperCase()}</span>
                      </div>
                    )}
                </>
              )}
              {last && (
                <div className="report-end">
                  <b>**End Of Report**</b>
                  <span>
                    This report is not subject to use for any medico-legal
                    purposes
                  </span>
                </div>
              )}
              <footer className="signature crown-signature">
                {/* <span className="signature-authority">
                  Authorized Signatory
                </span> */}
                <span className="signature-image">
                  <DoctorSignature />
                </span>
                <b className="signature-doctor">Dr. Parul Hans</b>
                <span className="signature-credentials">MD (Pathology)</span>
                <span className="signature-credentials">
                  Consultant Pathologist (Reg No.00233)
                </span>
                {/* <span className="signature-role">
                  Pathologist / Laboratory Director
                </span> */}
              </footer>
            </div>
            <div className="report-page-number">
              Page {index + 1} Of {pages.length}
            </div>
          </article>
        );
      })}
    </div>
  );
}
