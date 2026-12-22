import PatientInterpretation from "../common/PatientInterpretation";
import "./ResultEntry.css";
import { interpretationText } from "../../utils/interpretations";
import {
  isInterpretation,
  visibleInterpretation,
  interpretationFields,
  withInterpretations,
} from "../../utils/interpretations";
import ParameterConfigPanel from "../catalogue/ParameterConfigPanel";
import CalculationInputs from "./subcomponents/CalculationInputs";
import { api } from "../../api";
import DynamicResultInput from "./subcomponents/DynamicResultInput";
import FormulaTooltip from "./subcomponents/FormulaTooltip";
import FormulaStatus from "./subcomponents/FormulaStatus";
import { normalizeReportItem } from "../../utils/reportRows";
import { useCalculationPreview } from "./useCalculationPreview";
import { pendingFormulaRows } from "./pendingFormulaRows.js";
import { bookedTestLabels } from "./bookedTestLabels.js";
import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  useId,
} from "react";
import {
  // LuGripVertical,
  // LuArrowUp,
  // LuArrowDown,
  LuSave,
  LuUndo2,
  LuCheck,
  LuCircleAlert,
} from "react-icons/lu";
import {
  patientName,
  date,
  sortTestsByCatalogueOrder,
} from "../../utils/helpers";
import {
  isAbnormalResult,
  resolveReferenceRange,
} from "../../utils/genderReferenceRanges";
import { isResultRequired } from "../../utils/resultRequirement";
import {
  emptyWidalResult,
  isCompleteWidalResult,
  serializeWidalResult,
  widalGroups,
  widalResultFromRows,
} from "../../utils/widalResult";
import { useApp } from "../../context/AppContext";
import WidalResultEntry from "./subcomponents/WidalResultEntry";

export default function ResultForm({
  report: originalReport,
  patient,
  onFinalise,
}) {
  const { testGroups, reorderReportTests, syncSavedReport, currentUser } =
    useApp();

  const [appliedRows, setAppliedRows] = useState({});
  const [calculationInputs, setCalculationInputs] = useState(
    originalReport.calculationInputs,
  );
  const [specimenRow, setSpecimenRow] = useState("");
  const formulaDetailsGroup = useId();
  const report = useMemo(
    () => ({
      ...originalReport,
      calculationInputs,
      tests: originalReport.tests
        .map((row) => ({ ...row, ...appliedRows[row.reportItemId] }))
        .concat(
          Object.values(appliedRows).filter(
            (row) =>
              isInterpretation(row) &&
              !originalReport.tests.some(
                (t) => t.reportItemId === row.reportItemId,
              ),
          ),
        ),
    }),
    [originalReport, appliedRows, calculationInputs],
  );
  const bookedTests = useMemo(
    () => bookedTestLabels(report, testGroups),
    [report, testGroups],
  );

  const applyServerRows = (items) => {
    setAppliedRows((previous) => {
      const next = { ...previous };
      for (const item of items)
        next[item._id] = normalizeReportItem(item, previous[item._id]);
      return next;
    });
  };

  // 1. Initial order:
  // If report has explicit custom order, preserve its saved displayOrder.
  // Otherwise, default strictly to Test Catalogue order.
  const [orderedRows, setOrderedRows] = useState(() => {
    const rawTests = report.tests || [];
    if (report.hasCustomItemOrder) {
      return [...rawTests].sort(
        (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0),
      );
    }
    return sortTestsByCatalogueOrder(rawTests, testGroups);
  });

  // Keep orderedRows in sync if external report changes and user hasn't edited order locally
  useEffect(() => {
    const rawTests = report.tests || [];
    if (report.hasCustomItemOrder) {
      setOrderedRows(
        [...rawTests].sort(
          (a, b) => (a.displayOrder || 0) - (b.displayOrder || 0),
        ),
      );
    } else {
      setOrderedRows(sortTestsByCatalogueOrder(rawTests, testGroups));
    }
  }, [report.tests, report.hasCustomItemOrder, testGroups]);

  // 2. Controlled values keyed by reportItemId (or test.name)
  // so values remain permanently attached to their investigation row when dragged!
  const [valuesMap, setValuesMap] = useState(() => {
    const initial = {};
    (report.tests || []).forEach((t) => {
      const key = t.reportItemId || t.name;
      initial[key] = {
        ...interpretationFields(t),
        // A preselected checkbox is not a recorded review on draft saves.
        reviewed: t.reviewed,
        value: t.value ?? "",
        optionIds:
          Array.isArray(t.selectedOptions) && t.selectedOptions.length > 0
            ? t.selectedOptions.map((item) => item.id)
            : ["select", "radio", "multi-select"].includes(
                  t.resultConfig?.control,
                )
              ? []
              : undefined,
        remark: t.remark ?? "",
      };
    });
    return initial;
  });

  const [draftVersion, setDraftVersion] = useState(report.version);
  const [draftMessage, setDraftMessage] = useState("");
  const [draftError, setDraftError] = useState("");
  const [hiddenInterps, setHiddenInterps] = useState({});
  const [savingDraft, setSavingDraft] = useState(false);
  const canLoadApprovedFormulas = [
    "administrator",
    "pathologist",
    "technician",
  ].includes(currentUser?.role);
  const canFinalize = ["administrator", "pathologist"].includes(
    currentUser?.role,
  );
  const preview = useCalculationPreview(report, valuesMap);
  const [configRow, setConfigRow] = useState(null);
  const [previewRecords, setFormulaPreviews] = useState({});
  const formulaPreviews = useMemo(
    () => pendingFormulaRows(previewRecords),
    [previewRecords],
  );
  const [formulaPreviewError, setFormulaPreviewError] = useState("");
  useEffect(() => {
    const id = originalReport.backendId || originalReport.id;
    if (!id) return;
    const controller = new AbortController();
    // StrictMode cleans up its first effect before the scheduled request begins.
    const timer = setTimeout(() => {
      api
        .reportFormulaPreviews(id, controller.signal)
        .then((records) => {
          if (!controller.signal.aborted) {
            setFormulaPreviews(records);
            setFormulaPreviewError("");
          }
        })
        .catch((error) => {
          if (!controller.signal.aborted) setFormulaPreviewError(error.message);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [originalReport.backendId, originalReport.id, draftVersion]);

  const updateFieldValue = (key, field, val) => {
    setValuesMap((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        [field]: val,
      },
    }));
  };

  const availableWidalGroups = useMemo(
    () =>
      widalGroups({
        ...report,
        tests: report.tests.filter((row) => !isInterpretation(row)),
      }),
    [report],
  );
  const editableWidalGroups = availableWidalGroups.filter(
    (group) => group.canPersist,
  );
  const widalRowIds = useMemo(
    () =>
      new Set(
        editableWidalGroups.flatMap((group) =>
          group.rows.map((row) => String(row.reportItemId || row.name)),
        ),
      ),
    [editableWidalGroups],
  );
  const standardRows = withInterpretations(orderedRows).filter(
    (row) =>
      !["heading", "group", "section"].includes(row.inputType) &&
      !widalRowIds.has(String(row.reportItemId || row.name)),
  );
  const widalEntries = editableWidalGroups.map((group) => {
    const rows = group.rows.map((row) => ({
      ...row,
      value: valuesMap[row.reportItemId || row.name]?.value ?? row.value,
    }));
    return { group, ...widalResultFromRows(rows) };
  });

  const updateWidalResult = (group, nextResult) => {
    const value =
      nextResult.interpretation ||
      Object.values(nextResult.rows).some((row) =>
        Object.values(row).some(Boolean),
      )
        ? serializeWidalResult(nextResult)
        : "";
    setValuesMap((previous) => {
      const next = { ...previous };
      for (const row of group.rows) {
        const key = row.reportItemId || row.name;
        next[key] = { ...(next[key] || {}), value };
      }
      return next;
    });
  };

  // Reorder & drag state
  // const [dragIndex, setDragIndex] = useState(null);
  // const [dragOverIndex, setDragOverIndex] = useState(null);
  const [isDirtyOrder, setIsDirtyOrder] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderSuccess, setOrderSuccess] = useState(false);

  /*
  const moveRow = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= orderedRows.length) return;
    const next = [...orderedRows];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setOrderedRows(next);
    setIsDirtyOrder(true);
    setOrderError('');
    setOrderSuccess(false);
  };
  */

  /*
  const handleDragStart = (e, index) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', String(index));
    } catch {}
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDrop = (e, targetIndex) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    const next = [...orderedRows];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(targetIndex, 0, moved);
    setOrderedRows(next);
    setIsDirtyOrder(true);
    setOrderError('');
    setOrderSuccess(false);
    setDragIndex(null);
    setDragOverIndex(null);
  };
  */

  const handleSaveOrder = async () => {
    setSavingOrder(true);
    setOrderError("");
    setOrderSuccess(false);
    try {
      const orderedItemIds = orderedRows
        .map((t) => t.reportItemId)
        .filter(Boolean);

      if (orderedItemIds.length !== orderedRows.length) {
        throw new Error(
          "Some investigations are missing report item IDs. Please save or refresh.",
        );
      }

      const ordered = await reorderReportTests(
        report.backendId || report.id || report.number,
        orderedItemIds,
      );
      setDraftVersion(ordered?.version);
      setSavingOrder(false);
      setIsDirtyOrder(false);
      setOrderSuccess(true);
      setTimeout(() => setOrderSuccess(false), 3500);
    } catch (err) {
      setSavingOrder(false);
      setOrderError(
        err.message || "Failed to save investigation order. Please retry.",
      );
    }
  };

  const notesOnly = standardRows.every(isInterpretation);
  const observations = () =>
    orderedRows.map((test) => {
      const key = test.reportItemId || test.name;
      const vals = valuesMap[key] || {};
      return {
        ...test,
        value:
          vals.value !== undefined
            ? String(vals.value)
            : String(test.value ?? ""),
        ...(isInterpretation(test)
          ? {
              showTextRemark: vals.showTextRemark ?? test.showTextRemark,
              contentFormat: vals.contentFormat ?? test.contentFormat,
              reviewed: vals.reviewed,
              needsReview: vals.needsReview ?? test.needsReview,
            }
          : {}),
        optionIds: vals.optionIds,
        override:
          vals.override?.value && vals.override?.reason
            ? vals.override
            : undefined,
        remark: vals.remark !== undefined ? vals.remark : (test.remark ?? ""),
      };
    });
  const [allowPartial, setAllowPartial] = useState(false);
  const [warning, setWarning] = useState(null);
  const dialog = useRef(null);
  const submitting = useRef(false);
  useEffect(() => {
    if (warning && !dialog.current.open) dialog.current.showModal();
  }, [warning]);

  const publish = async (submission, confirmed) => {
    if (submitting.current || savingDraft || !canFinalize) return;
    submitting.current = true;
    setSavingDraft(true);
    setDraftError("");
    try {
      await onFinalise(
        { ...report, version: draftVersion, tests: submission.tests },
        submission.values,
        allowPartial,
        confirmed,
      );
    } catch (error) {
      setDraftError(
        error.status === 409
          ? "This report has been updated by another user. Please reload the latest version."
          : error instanceof TypeError
            ? "Unable to finalize the report. Your entered results have been preserved."
            : error.message || "Unable to finalize report.",
      );
    } finally {
      submitting.current = false;
      setSavingDraft(false);
      setWarning(null);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!canFinalize || savingDraft || warning) return;
    setDraftError("");
    setDraftMessage("");
    if (preview.error) return setDraftError(preview.error);
    if (
      Object.values(valuesMap).some(
        ({ override }) =>
          override?.value &&
          (!override.value.trim() || (override.reason || "").trim().length < 5),
      )
    ) {
      return setDraftError(
        "Enter an override value and a reason of at least five characters.",
      );
    }
    if (
      widalEntries.some(
        ({ result, conflict, hasSerializedResult }) =>
          conflict || (hasSerializedResult && !isCompleteWidalResult(result)),
      )
    ) {
      return setDraftError(
        "Complete all 24 Widal dilutions and select the final result before finalising.",
      );
    }
    const tests = observations().filter(
      (row) => !["heading", "section", "group"].includes(row.inputType),
    );
    const missing = [];
    const pendingReviews = [];
    for (const row of tests) {
      if (isInterpretation(row)) {
        if (row.showTextRemark && row.needsReview && row.reviewed === undefined && interpretationText(row)) {
          pendingReviews.push(row);
          continue;
        }
        if (
          row.showTextRemark &&
          row.needsReview &&
          !row.reviewed &&
          interpretationText(row)
        )
          return setDraftError(
            "Review or hide the template for " +
              row.name +
              " before finalizing.",
          );
        continue;
      }
      const calc = preview[row.reportItemId]?.calculation;
      if (row.formulaSnapshot || row.resultConfig?.control === "calculated") {
        if (["CALCULATED", "OVERRIDDEN"].includes(calc?.status)) continue;
        if (calc?.status !== "PENDING_INPUTS" || !calc.pendingBooked)
          return setDraftError(
            "Review invalid calculations before finalizing. " +
              row.name +
              " - " +
              (calc?.message || "Missing approved formula."),
          );
      } else if (
        Array.isArray(row.optionIds)
          ? row.optionIds.length
          : String(row.value ?? "").trim()
      )
        continue;
      missing.push(row);
    }
    if (pendingReviews.length) {
      const names = pendingReviews.map(row => [row.parentPanelName, row.name].filter(Boolean).join(" · "));
      if (!window.confirm("Confirm you reviewed these interpretations for this patient before finalising:\n\n" + names.join("\n"))) return;
      for (const row of pendingReviews) row.reviewed = true;
    }
    if (
      missing.length ===
      tests.filter(
        (row) => !isInterpretation(row) || visibleInterpretation(row),
      ).length
    )
      return setDraftError(
        "Enter at least one observed result before finalizing.",
      );
    const submission = {
      tests,
      values: new FormData(event.currentTarget),
      missing,
    };
    if (missing.some(isResultRequired)) {
      if (!allowPartial)
        return setDraftError(
          "Please complete all required results or enable Allow Partial Report.",
        );
      return setWarning(submission);
    }
    return publish(submission, false);
  };

  const attemptedFormulaLoad = useRef(false);
  const applyApprovedFormulas = useCallback(
    async (refreshStale = false) => {
      setSavingDraft(true);
      setDraftMessage("");
      setDraftError("");
      try {
        const result = await api.applyApprovedFormulas(
          report.backendId || report.id,
          draftVersion,
          refreshStale,
        );
        setDraftVersion(result.version);
        if (result.applied) {
          applyServerRows(result.items);
          syncSavedReport?.(report.backendId || report.id, {
            version: result.version,
            items: result.items,
          });
        }
        setDraftMessage(
          result.applied
            ? "Approved formulas loaded."
            : refreshStale
              ? "No eligible blank formula rows to refresh."
              : "",
        );
      } catch (error) {
        setDraftError(error.message);
      } finally {
        setSavingDraft(false);
      }
    },
    [report.backendId, report.id, draftVersion, syncSavedReport],
  );

  useEffect(() => {
    if (
      !canLoadApprovedFormulas ||
      !draftVersion ||
      attemptedFormulaLoad.current ||
      !originalReport.tests.some(
        (row) =>
          row.formulaSnapshot ||
          (!isInterpretation(row) &&
            !row.resultConfig &&
            !String(row.value ?? "").trim()),
      )
    )
      return;
    attemptedFormulaLoad.current = true;
    applyApprovedFormulas();
  }, [
    applyApprovedFormulas,
    canLoadApprovedFormulas,
    draftVersion,
    originalReport.tests,
  ]);

  const hideNote = (row) => {
    const key = row.reportItemId || row.name;
    setHiddenInterps((prev) => ({ ...prev, [key]: true }));
    setValuesMap((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), showTextRemark: false },
    }));
  };

  const saveInterpretation = async (row) => {
    const id = report.backendId || report.id;
    setSavingDraft(true);
    setDraftError("");
    setDraftMessage("");
    try {
      const updated = await api.saveResults(id, [{
        reportItemId: row.reportItemId,
        bookedServiceId: row.bookedServiceId,
        parameterDefId: row.parameterDefId,
        value: row.value,
        ...interpretationFields(row),
      }], draftVersion);
      const saved = updated.items.find(item => item._id === row.reportItemId);
      setDraftVersion(updated.version);
      applyServerRows(updated.items);
      syncSavedReport?.(id, updated);
      setValuesMap(prev => ({
        ...prev,
        [saved._id]: {
          ...interpretationFields(saved),
          reviewed: prev[saved._id]?.reviewed,
          value: saved.value,
          remark: saved.remark,
          needsReview: saved.needsReview,
        },
      }));
      return saved;
    } finally {
      setSavingDraft(false);
    }
  };

  const saveDraft = async () => {
    setSavingDraft(true);
    setDraftMessage("");
    setDraftError("");
    try {
      const updated = await api.saveResults(
        report.backendId || report.id,
        observations().map((row) => ({
          reportItemId: row.reportItemId,
          ...interpretationFields(row),
          testName: row.name,
          remark: row.remark,
          ...(row.formulaSnapshot || row.resultConfig?.control === "calculated"
            ? row.override
              ? { override: row.override }
              : {}
            : row.optionIds
              ? { optionIds: row.optionIds }
              : { value: row.value }),
        })),
        draftVersion,
      );
      setDraftVersion(updated.version);
      applyServerRows(updated.items);
      setValuesMap((previous) => {
        const next = { ...previous };
        for (const item of updated.items.filter(isInterpretation)) {
          next[item._id] = {
            ...interpretationFields(item),
            reviewed: previous[item._id]?.reviewed,
            value: item.value,
            remark: item.remark,
            needsReview: item.needsReview,
          };
        }
        return next;
      });
      setCalculationInputs(
        updated.calculationInputs ?? report.calculationInputs,
      );
      syncSavedReport?.(report.backendId || report.id, updated);
      const discrepancies = updated.items.filter((item) => {
        const local = preview[item._id];
        return (
          local?.calculation?.status === "CALCULATED" &&
          !valuesMap[item._id]?.override?.value &&
          (item.calculation?.status !== "CALCULATED" ||
            item.value !== local.value)
        );
      });
      setDraftMessage(
        discrepancies.length
          ? "Draft saved with backend results. Review calculation differences for " +
              discrepancies.map((item) => item.testNameSnapshot).join(", ") +
              "."
          : "Draft results saved.",
      );
    } catch (error) {
      setDraftError(error.message || "Could not save draft results.");
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <>
      {canFinalize && Object.keys(formulaPreviews).length > 0 && (
        <details className="pending-formulas">
          <summary>
            Pending formulas
            <span>{Object.keys(formulaPreviews).length}</span>
          </summary>
          <div className="pending-formula-list">
            {Object.entries(formulaPreviews).map(([id, item]) => (
              <button
                type="button"
                key={id}
                className="secondary small"
                aria-expanded={configRow === id}
                onClick={() => setConfigRow(configRow === id ? null : id)}
              >
                <span>
                  {item.definition.name} ({item.testId?.slice(-6)})
                </span>
                <b>{configRow === id ? "Close" : "Configure"}</b>
              </button>
            ))}
          </div>
          {formulaPreviews[configRow] && (
            <>
              <p>
                Changes apply to this test across the lab. Review inputs, save
                the draft and approve it before refreshing blank rows.
              </p>
              <ParameterConfigPanel
                editable
                initialParameter={formulaPreviews[configRow].parameterId}
                key={configRow}
                testId={formulaPreviews[configRow].testId}
              />
            </>
          )}
        </details>
      )}
      <form className="panel result-form" onSubmit={handleSubmit}>
        <header>
          <div>
            <h2>
              {report.number} · {patientName(patient)}
            </h2>
            {bookedTests.summary && (
              <p title={bookedTests.fullNames}>{bookedTests.summary}</p>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {report.hasCustomItemOrder && (
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 650,
                  color: "#15803d",
                  background: "#dcfce7",
                  padding: "3px 8px",
                  borderRadius: "4px",
                }}
              >
                Custom Order Saved
              </span>
            )}
            <span className="status draft">Draft</span>
          </div>
        </header>

        {/* Reorder Toolbar */}
        {(isDirtyOrder || savingOrder || orderError || orderSuccess) && (
          <div className="result-order-toolbar">
            {/* <p className="reorder-instructions">
          <LuGripVertical /> Drag rows to adjust investigation sequence for results and report.
        </p> */}
            <div className="order-actions-group">
              {orderSuccess && (
                <span
                  style={{
                    fontSize: "12px",
                    color: "#15803d",
                    fontWeight: 600,
                  }}
                >
                  <LuCheck
                    style={{ verticalAlign: "middle", marginRight: "4px" }}
                  />{" "}
                  Order saved!
                </span>
              )}
              {/* Show the save button only while there are order changes or a save is in progress. */}
              {(isDirtyOrder || savingOrder || orderError) && (
                <button
                  type="button"
                  className={`save-order-btn ${isDirtyOrder ? "is-dirty" : ""}`}
                  onClick={handleSaveOrder}
                  disabled={savingOrder}
                  title="Save changes to database"
                >
                  <LuSave />{" "}
                  {savingOrder ? "Saving Order..." : "Save New Order"}
                </button>
              )}
            </div>
          </div>
        )}

        {orderError && (
          <div className="reorder-error-banner" role="alert">
            <span>
              <LuCircleAlert
                style={{ verticalAlign: "middle", marginRight: "6px" }}
              />
              {orderError}
            </span>
            <button
              type="button"
              className="reorder-retry-btn"
              onClick={handleSaveOrder}
            >
              Retry
            </button>
          </div>
        )}

        {orderSuccess && (
          <div className="reorder-success-banner" role="status">
            <LuCheck /> Investigation order updated successfully. This sequence
            will appear in Result Entry and the generated report / PDF.
          </div>
        )}

        <CalculationInputs
          reportId={report.backendId || report.id}
          rows={report.tests.filter((row) => !isInterpretation(row))}
          version={draftVersion}
          busy={savingDraft}
          preview={preview}
          canResolve={canFinalize}
          bookedServices={report.bookedServices}
          evidence={report.calculationInputs}
          selection={specimenRow}
          setSelection={setSpecimenRow}
          onSaved={(updated) => {
            setDraftVersion(updated.version);
            applyServerRows(updated.items);
            setCalculationInputs(
              updated.calculationInputs ?? report.calculationInputs,
            );
            syncSavedReport?.(report.backendId || report.id, updated);
          }}
        />
        {(preview.error || formulaPreviewError) && (
          <p role="alert">{preview.error || formulaPreviewError}</p>
        )}
        {availableWidalGroups.some((group) => !group.canPersist) && (
          <p role="alert">
            This Widal result configuration cannot safely store the required
            matrix through the existing result API. Its original result field
            remains available; no Widal values have been changed.
          </p>
        )}
        {widalEntries.map(({ group, result, conflict }) => (
          <React.Fragment key={group.key}>
            {conflict && (
              <p className="widal-conflict" role="alert">
                Saved Widal matrix copies disagree. Review every field and save
                the corrected draft before finalising.
              </p>
            )}
            <WidalResultEntry
              group={group}
              result={result || emptyWidalResult()}
              onChange={(next) => updateWidalResult(group, next)}
            />
          </React.Fragment>
        ))}
        {/* Interpretations are configured in Test Catalogue.
        {canLoadApprovedFormulas && report.bookedServices?.length > 0 && (
          <div className="interpretation-actions" role="group" aria-label="Investigation interpretations">
            <span className="interpretation-actions-label">
              <LuFilePenLine aria-hidden="true" size={16} />
              Add interpretation
            </span>
            {report.bookedServices.map((service) => {
              const count = hiddenForService(service).length;
              const action = count > 1 ? `Restore ${count} interpretations` : count ? "Restore Interpretation" : "Add Interpretation";
              const Icon = count ? LuUndo2 : LuPlus;
              return (
                <button
                  type="button"
                  key={service.serviceId}
                  className="interpretation-action"
                  aria-label={`${action} · ${service.name}`}
                  title={`${action} · ${service.name}`}
                  disabled={savingDraft}
                  onClick={() => addNote(service)}
                >
                  <Icon aria-hidden="true" size={15} strokeWidth={2.5} />
                  <span>{count > 0 ? "Restore · " : ""}{service.name}</span>
                </button>
              );
            })}
          </div>
        )} */}
        {standardRows.length > 0 && (
          <div className="table-scroll">
            <table className="app-table result-table clinical-result-table">
              <thead>
                <tr>
                  {notesOnly ? (
                    <>
                      <th>Parameter</th>
                      <th>Remark</th>
                    </>
                  ) : (
                    <>
                      <th className="th-drag">Order</th>
                      <th>Test</th>
                      <th>Formula</th>
                      <th>Value</th>
                      <th>Unit</th>
                      <th>Reference range</th>
                      {/* <th>Remark</th> */}
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {standardRows.map((test, index) => {
                  const rowKey = test.reportItemId || test.name;
                  if (isInterpretation(test) && hiddenInterps[rowKey]) {
                    return <tr key={rowKey}><td colSpan={notesOnly ? 2 : 6}>
                      <button type="button" className="secondary" disabled={savingDraft}
                        onClick={() => {
                          setHiddenInterps(prev => ({ ...prev, [rowKey]: false }));
                          updateFieldValue(rowKey, "showTextRemark", true);
                        }}>
                        <LuUndo2 aria-hidden="true" /> Restore {test.name} · {test.parentPanelName}
                      </button>
                    </td></tr>;
                  }
                  const currentVals = valuesMap[rowKey] || {
                    value: test.value ?? "",
                    remark: test.remark ?? "",
                  };
                  if (isInterpretation(test)) {
                    return (
                      <tr key={rowKey} className="result-row">
                        <td colSpan={notesOnly ? 2 : 6}>
                          <PatientInterpretation
                            row={{ ...test, ...currentVals }}
                            canManage={canFinalize}
                            onSavePatient={saveInterpretation}
                            onRemove={
                              canLoadApprovedFormulas ? hideNote : undefined
                            }
                            disabled={savingDraft || !canLoadApprovedFormulas}
                            update={(fields) =>
                              setValuesMap((prev) => ({
                                ...prev,
                                [rowKey]: {
                                  ...currentVals,
                                  ...prev[rowKey],
                                  ...fields,
                                },
                              }))
                            }
                          />
                        </td>
                      </tr>
                    );
                  }
                  const calculated = preview[rowKey];
                  const rangeContext = { patient, report };
                  const abnormal =
                    !test.formulaSnapshot &&
                    Array.isArray(currentVals.optionIds)
                      ? Boolean(
                          test.resultConfig?.options.some(
                            (item) =>
                              currentVals.optionIds.includes(item.id) &&
                              item.interpretation === "abnormal",
                          ),
                        )
                      : isAbnormalResult(test, {
                          ...rangeContext,
                          value: test.formulaSnapshot
                            ? calculated?.value
                            : currentVals.value,
                          live: true,
                        });
                  const referenceRange = resolveReferenceRange(
                    test,
                    rangeContext,
                  ).range;
                  const options = test.legacyResultOptions || [];
                  const parentLabel = bookedTests.labelFor(test);

                  return (
                    <tr key={rowKey} className="result-row">
                      <td className="td-drag">
                        <div className="drag-cell-content">
                          {/* <span
                        className="row-drag-handle"
                        title="Drag to reorder investigation"
                      >
                        <LuGripVertical />
                      </span> */}
                          <span className="row-order-badge">#{index + 1}</span>
                          {/* <div className="row-arrow-buttons">
                        <button
                          type="button"
                          className="row-arrow-btn"
                          disabled={index === 0}
                          onClick={() => moveRow(index, -1)}
                          title="Move up"
                        >
                          <LuArrowUp />
                        </button>
                        <button
                          type="button"
                          className="row-arrow-btn"
                          disabled={index === orderedRows.length - 1}
                          onClick={() => moveRow(index, 1)}
                          title="Move down"
                        >
                          <LuArrowDown />
                        </button>
                      </div> */}
                        </div>
                      </td>
                      <td>
                        {test.groupPath?.length > 0 && (
                          <small className="block">
                            {test.groupPath.join(" / ")}
                          </small>
                        )}
                        <b>{test.name}</b>
                        {parentLabel && parentLabel !== test.name && (
                          <small
                            className="result-test-category"
                            title={bookedTests.parentName(test)}
                          >
                            {parentLabel}
                          </small>
                        )}
                      </td>
                      <td>
                        <FormulaTooltip
                          group={formulaDetailsGroup}
                          snapshot={
                            test.formulaSnapshot || formulaPreviews[rowKey]
                          }
                          calculation={calculated?.calculation}
                          canEdit={["administrator", "pathologist"].includes(
                            currentUser?.role,
                          )}
                        />
                      </td>
                      <td>
                        <div
                          className={`result-observed-field${abnormal ? " is-abnormal" : ""}`}
                        >
                          {test.resultConfig || test.formulaSnapshot ? (
                            <DynamicResultInput
                              test={test}
                              value={
                                test.formulaSnapshot
                                  ? calculated?.value
                                  : currentVals.value
                              }
                              optionIds={currentVals.optionIds}
                              onValue={(value) =>
                                updateFieldValue(rowKey, "value", value)
                              }
                              onOptions={(ids) =>
                                updateFieldValue(rowKey, "optionIds", ids)
                              }
                            />
                          ) : test.testType === "document" ||
                            test.inputType === "multiline" ? (
                            <textarea
                              name={rowKey}
                              data-report-item-id={test.reportItemId}
                              aria-label={test.name + " result"}
                              value={currentVals.value}
                              rows={3}
                              onChange={(e) =>
                                updateFieldValue(
                                  rowKey,
                                  "value",
                                  e.target.value,
                                )
                              }
                              placeholder="Enter narrative findings..."
                              style={{
                                width: "100%",
                                fontSize: "12px",
                                padding: "6px",
                              }}
                            />
                          ) : options.length ? (
                            <select
                              name={rowKey}
                              data-report-item-id={test.reportItemId}
                              aria-label={test.name + " result"}
                              value={currentVals.value}
                              onChange={(e) =>
                                updateFieldValue(
                                  rowKey,
                                  "value",
                                  e.target.value,
                                )
                              }
                            >
                              <option value="">Select result</option>
                              {currentVals.value &&
                                !options.includes(currentVals.value) && (
                                  <option value={currentVals.value}>
                                    {currentVals.value}
                                  </option>
                                )}
                              {options.map((option) => (
                                <option key={option}>{option}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              name={rowKey}
                              data-report-item-id={test.reportItemId}
                              aria-label={test.name + " result"}
                              value={currentVals.value}
                              onChange={(e) =>
                                updateFieldValue(
                                  rowKey,
                                  "value",
                                  e.target.value,
                                )
                              }
                              placeholder="Enter result"
                            />
                          )}
                        </div>
                        <FormulaStatus
                          test={test}
                          calculation={calculated?.calculation}
                          onReviewSpecimen={() => {
                            setSpecimenRow(test.reportItemId);
                            const details = document.getElementById(
                              "calculation-specimen-details",
                            );
                            details?.scrollIntoView({ block: "nearest" });
                          }}
                        />
                        {test.formulaSnapshot?.definition &&
                          ["administrator", "pathologist"].includes(
                            currentUser?.role,
                          ) && (
                            <details className="mt-1 text-xs">
                              <summary>Manual override</summary>
                              <input
                                aria-label="Override value"
                                value={currentVals.override?.value || ""}
                                onChange={(event) =>
                                  updateFieldValue(rowKey, "override", {
                                    ...currentVals.override,
                                    value: event.target.value,
                                  })
                                }
                              />
                              <input
                                aria-label="Override reason"
                                placeholder="Reason (required)"
                                minLength={5}
                                required={Boolean(currentVals.override?.value)}
                                value={currentVals.override?.reason || ""}
                                onChange={(event) =>
                                  updateFieldValue(rowKey, "override", {
                                    ...currentVals.override,
                                    reason: event.target.value,
                                  })
                                }
                              />
                            </details>
                          )}
                      </td>
                      <td>
                        <input
                          name={`${rowKey}-unit`}
                          value={test.unit || ""}
                          placeholder="Unit"
                          disabled
                          title="Unit is configured in test catalogue"
                        />
                      </td>
                      <td>
                        <input
                          name={`${rowKey}-range`}
                          value={referenceRange}
                          placeholder="Reference range"
                          disabled
                          title="Reference range is configured in test catalogue"
                        />
                      </td>
                      {/* <td>
                    <input
                      name={`${rowKey}-remark`}
                      value={currentVals.remark}
                      onChange={(e) =>
                        updateFieldValue(rowKey, 'remark', e.target.value)
                      }
                      placeholder="Optional remark"
                    />
                  </td> */}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <footer
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              gap: "16px",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "12px",
                fontWeight: 750,
                color: "#475569",
              }}
            >
              Reported on:{" "}
              <input
                name="reportedOn"
                defaultValue={report.reportedOn || date()}
                style={{
                  width: "110px",
                  padding: "6px 8px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                }}
              />
            </label>
            <p style={{ margin: 0 }}>
              Verify observations, units, reference ranges and remarks before
              finalising.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {draftError && <p role="alert">{draftError}</p>}
            {draftMessage && <p role="status">{draftMessage}</p>}
            {canLoadApprovedFormulas &&
              (Object.keys(formulaPreviews).length > 0 ||
                report.tests.some(
                  (row) =>
                    (row.formulaSnapshot ||
                      row.resultConfig?.control === "calculated") &&
                    !String(row.value ?? "").trim(),
                )) && (
                <button
                  type="button"
                  disabled={savingDraft}
                  onClick={() => applyApprovedFormulas(true)}
                >
                  Refresh approved formulas on blank rows
                </button>
              )}
            {canFinalize && (
              <label className="partial-toggle">
                <input
                  type="checkbox"
                  role="switch"
                  checked={allowPartial}
                  disabled={savingDraft}
                  onChange={(event) => setAllowPartial(event.target.checked)}
                />
                <span className="partial-switch" aria-hidden="true" />
                Allow partial report
              </label>
            )}
            <button type="button" disabled={savingDraft} onClick={saveDraft}>
              Save draft
            </button>
            {canFinalize && (
              <button type="submit" disabled={savingDraft}>
                {submitting.current ? "Finalising..." : "Finalise report"}
              </button>
            )}
          </div>
        </footer>
      </form>
      {warning && (
        <dialog
          ref={dialog}
          className="partial-dialog"
          aria-labelledby="partial-title"
          onCancel={(event) => {
            event.preventDefault();
            if (!savingDraft) setWarning(null);
          }}
        >
          <h2 id="partial-title">Finalise Partial Report?</h2>
          <p>
            {warning.missing.length} missing result
            {warning.missing.length === 1 ? "" : "s"}
          </p>
          <p>
            These blank results and pending calculations will be excluded. You
            can complete them later.
          </p>
          <ul tabIndex={0}>
            {warning.missing.map((row) => {
              const parent = bookedTests.labelFor(row);
              return (
                <li key={row.reportItemId}>
                  {[
                    row.name,
                    ...(row.groupPath || []).slice().reverse(),
                    parent,
                  ]
                    .filter(Boolean)
                    .join(" - ")}
                  {row.formulaSnapshot && " (calculation pending)"}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="secondary"
              disabled={savingDraft}
              onClick={() => setWarning(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingDraft}
              onClick={() => publish(warning, true)}
            >
              {savingDraft ? "Finalising..." : "Confirm Partial Report"}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
