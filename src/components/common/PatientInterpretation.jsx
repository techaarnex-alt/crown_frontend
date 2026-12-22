import React, { useState } from "react";
import { LuBookOpen, LuSave } from "react-icons/lu";
import InterpretationEditor from "./InterpretationEditor";
import { api } from "../../api";
import { interpretationText } from "../../utils/interpretations";

export default function PatientInterpretation({
  row,
  update,
  canManage,
  onSavePatient,
  onRemove,
  disabled = false,
}) {
  const [message, setMessage] = useState("");

  const [busy, setBusy] = useState(false);
  async function savePatient() {
    setBusy(true);
    setMessage("");
    try {
      await onSavePatient(row);
      setMessage("Interpretation saved for this patient.");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function saveDefault() {
    let patientSaved = false;
    setBusy(true);
    setMessage("");
    try {
      const master = await api.interpretationMasters(row.bookableTestId);
      const templates = master.interpretations.slice();
      const index = templates.findIndex((t) => t.id === row.parameterDefId);
      if (
        index < 0 &&
        templates.some(
          (t) => t.name.trim().toLowerCase() === row.name.trim().toLowerCase(),
        )
      )
        throw new Error(
          "A different template has this heading. Use Interpretation defaults in Test Catalogue.",
        );
      if (
        !window.confirm(
          (onSavePatient ? "Save this patient's interpretation and update the catalogue default for " :
            "Save the current content and visibility as the default for ") +
            master.name +
            " / " +
            (templates[index]?.name || row.name) +
            "? This affects future bookings. Remove any patient-specific details first.",
        )
      )
        return;
      const saved = onSavePatient ? await onSavePatient(row) : row;
      patientSaved = Boolean(onSavePatient);
      const item = {
        ...(templates[index] || { id: row.parameterDefId, name: row.name }),
        defaultResult: saved.value,
        contentFormat: saved.contentFormat,
        showTextRemark: saved.showTextRemark,
      };
      if (index < 0) templates.push(item);
      else templates[index] = item;
      await api.interpretationMasters(master.id, {
        revision: master.revision,
        interpretations: templates,
      });
      setMessage(patientSaved ? "Saved for this patient and updated in Test Catalogue." : "Default saved for future bookings.");
    } catch (e) {
      setMessage((patientSaved ? "Patient saved. Catalogue update could not be confirmed. " : "") + e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="lis-note">
      <strong>{row.name}</strong> · {row.parentPanelName}
      <InterpretationEditor
        label={row.name}
        value={row.value}
        contentFormat={row.contentFormat}
        disabled={disabled || busy}
        onChange={(value, contentFormat) => {
          setMessage("");
          update({ value, contentFormat, reviewed: false, needsReview: true });
        }}
      />
      <label>
        <input
          type="checkbox"
          disabled={disabled || busy}
          checked={!!row.showTextRemark}
          onChange={(e) => update({ showTextRemark: e.target.checked })}
        />{" "}
        Show in report
      </label>
      {row.needsReview && interpretationText(row) && (
        <label>
          <input
            type="checkbox"
            disabled={disabled || busy}
            checked={row.reviewed ?? Boolean(onSavePatient)}
            onChange={(e) => update({ reviewed: e.target.checked })}
          />{" "}
          I reviewed this template for this patient
          {onSavePatient && row.reviewed === undefined && " (confirm at finalisation)"}
        </label>
      )}
      {onSavePatient && (
        <button type="button" className="secondary" disabled={disabled || busy} onClick={savePatient}>
          <LuSave aria-hidden="true" /> Save for patient
        </button>
      )}
      {canManage && row.bookableTestId && (
        <button
          type="button"
          className="secondary"
          disabled={disabled || busy}
          onClick={saveDefault}
        >
          <LuBookOpen aria-hidden="true" /> {onSavePatient ? "Save patient & update catalogue" : "Save as Default"}
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          className="secondary"
          style={{ color: "#b91c1c", borderColor: "#fecaca" }}
          disabled={disabled || busy}
          onClick={() => onRemove(row)}
        >
          Remove
        </button>
      )}
      {row.remark && <div style={{ whiteSpace: "pre-wrap" }}>{row.remark}</div>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
