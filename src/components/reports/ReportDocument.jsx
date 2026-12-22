import {
  isInterpretation,
  interpretationText,
} from "../../utils/interpretations";
import React, {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { patientName, date } from "../../utils/helpers";
import { paginateReport, planReportPages } from "../../utils/reportPagination";
import InterpretationContent from "../common/InterpretationContent";
import { richDocument } from "../../utils/interpretationPagination";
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
  return flag === "H" ? "High" : flag === "L" ? "Low" : "Abnormal";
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
  const initial = useMemo(
    () => planReportPages(report || {}, testGroups),
    [report, testGroups, patient?.name, patient?.id, patient?.reference, patient?.gender,
      patient?.age, patient?.ageUnit, withoutLetterhead],
  );
  const [layout, setLayout] = useState(null);
  const measured = layout?.initial === initial ? layout : null;
  const pages = measured?.pages || initial;

  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stack || measured) return;
    let cancelled = false;
    let observer;
    let frame;
    const measure = () => {
      if (cancelled || !stack.isConnected) return;
      const paper = stack.querySelector(".report-paper");
      if (!paper?.offsetWidth || !paper.offsetHeight || !paper.getBoundingClientRect().width) {
        observer ??= new ResizeObserver(() => {
          if (paper?.offsetWidth && paper.offsetHeight) {
            observer.disconnect();
            frame = requestAnimationFrame(measure);
          }
        });
        observer.observe(paper);
        return;
      }
      const result = paginateReport(stack, initial);
      setLayout({initial, pages:result || initial, overflow:!result});
    };
    // Force style resolution before requesting the font readiness promise.
    stack.getBoundingClientRect();
    Promise.allSettled([document.fonts?.ready, ...Array.from(stack.querySelectorAll("img"), img => img.decode())])
      .then(() => {
        if (!cancelled) frame = requestAnimationFrame(measure);
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [initial, measured]);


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
          : measured
            ? "ready"
            : "measuring"
      }
      aria-busy={!measured}
      className={`report-stack crown-report ${!measured ? "report-measurement" : ""} ${withoutLetterhead ? "without-letterhead" : ""} ${pdfExport ? "pdf-export" : ""}`}
    >
      {pages.map((chunk, index) => {
        const last = index === pages.length - 1;
        const continued =
          index > 0 && pages[index - 1].sectionIndex === chunk.sectionIndex;
        const isTestStart = !continued;
        const department = String(chunk.department || "").trim();
        const notesOnly = chunk.rows.length > 0 &&
          chunk.rows.every(entry => isInterpretation(entry.row));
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
              {(!measured || isTestStart) && (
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
              )}
              {((!measured && chunk.rows.length > 0) || !isTestStart) && (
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
              {department && !chunk.widalResult && (
                <div className="report-department-heading">
                  {department.toUpperCase()}
                </div>
              )}
              {chunk.widalResult ? (
                <WidalReportSection
                  department={department}
                  result={chunk.widalResult}
                />
              ) : (
                <>
                  <table
                    className={`report-table crown-table${notesOnly ? " notes-only-table" : " with-flags"}`}
                  >
                    {!notesOnly && (
                      <thead>
                        <tr>
                          <th>Tests</th>
                          <th>Results</th>
                          <th>Units</th>
                          <th>Biological Reference Range</th>
                          <th>Flag</th>
                        </tr>
                      </thead>
                    )}
                    <tbody>
                      {chunk.rows.map(
                        (
                          { row: test, key, continuation, fragment },
                          rowIndex,
                        ) => {
                          const headings = headingsAt(chunk.rows, rowIndex);
                          if (isInterpretation(test)) {
                            const hasPrecedingObservation =
                              rowIndex > 0 &&
                              !isInterpretation(chunk.rows[rowIndex - 1].row);
                            const fullHtmlValue =
                              test.contentFormat === "html"
                                ? richDocument(test)
                                : "";
                            const htmlValue =
                              test.contentFormat === "html"
                                ? (fragment ?? fullHtmlValue)
                                : "";
                            const startsWithMatchingHeading =
                              !continuation &&
                              test.contentFormat === "html" &&
                              Boolean(test.name?.trim()) &&
                              (() => {
                                const match = fullHtmlValue
                                  .trim()
                                  .match(
                                    /^<(?:h[1-6]|p|div)\b[^>]*>\s*(?:<(?:strong|b)\b[^>]*>)?([^<]+)(?:<\/(?:strong|b)>)?\s*<\/(?:h[1-6]|p|div)>/i,
                                  );
                                return (
                                  match &&
                                  match[1].trim().toLowerCase() ===
                                    test.name.trim().toLowerCase()
                                );
                              })();
                            const hasInlineHeading =
                              !continuation &&
                              test.contentFormat === "html" &&
                              test.name?.trim().toLowerCase() ===
                                "interpretation" &&
                              /<(?:h[1-6]|p|div)\b[^>]*>\s*(?:<(?:strong|b)\b[^>]*>)?\s*interpretation\s*(?:<\/(?:strong|b)>)?\s*<\/(?:h[1-6]|p|div)>/i.test(
                                fullHtmlValue,
                              );
                            const showHeading =
                              Boolean(test.name?.trim()) &&
                              (continuation ||
                                (!startsWithMatchingHeading &&
                                  !hasInlineHeading));
                            return (
                              <React.Fragment key={key}>
                                {headings.map((heading, depth) => (
                                  <tr className="crown-panel-row" key={depth}>
                                    <td colSpan={notesOnly ? 1 : 5}>
                                      {heading}
                                    </td>
                                  </tr>
                                ))}
                                <tr
                                  data-layout-row=""
                                  className={`report-interpretation${hasPrecedingObservation ? " report-interpretation-start" : ""}`}
                                  data-report-item-id={
                                    continuation ? undefined : test.reportItemId
                                  }
                                >
                                  <td
                                    colSpan={notesOnly ? 1 : 5}
                                    className="report-interpretation-cell"
                                  >
                                    <div className="report-interpretation-block">
                                      {showHeading && (
                                        <div className="report-interpretation-heading">
                                          <strong>
                                            {test.name}
                                            {continuation && " (Continued)"}
                                          </strong>
                                        </div>
                                      )}
                                      {test.contentFormat === "html" ? (
                                        <InterpretationContent
                                          contentFormat="html"
                                          value={htmlValue}
                                        />
                                      ) : (
                                        <div className="report-interpretation-plain">
                                          {fragment ?? interpretationText(test)}
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              </React.Fragment>
                            );
                          }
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
                          const flag =
                            continuation || !hasObserved
                              ? ""
                              : resultFlagLabel(
                                  test.value || observed,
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
                                  <td colSpan={5}>{heading}</td>
                                </tr>
                              ))}
                              <tr
                                data-layout-row=""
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
                                <td>{continuation ? "" : test.unit}</td>

                                <td>
                                  <span className="crown-range">
                                    {referenceRange}
                                  </span>
                                </td>
                                <td>
                                  {flag && <b className="crown-flag">{flag}</b>}
                                </td>
                              </tr>
                              {((narrative && hasObserved) || test.remark) && (
                                <tr className="report-narrative-row">
                                  <td colSpan={5}>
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
                  {/* {specimen &&
                    (!pages[index + 1] ||
                      pages[index + 1].sectionIndex !== chunk.sectionIndex) && (
                      <div className="crown-specimen">
                        <b>Specimen:</b>
                        <span>{String(specimen).toUpperCase()}</span>
                      </div>
                    )} */}
                </>
              )}
              {last && (
                <div className="report-end">
                  <b>**End Of Report**</b>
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
