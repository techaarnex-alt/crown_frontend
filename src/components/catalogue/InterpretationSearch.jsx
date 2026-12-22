import React, { useEffect, useState } from "react";
import { api } from "../../api";
import Interpretations from "./Interpretations";

export default function InterpretationSearch() {
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState("");
  const [master, setMaster] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    api
      .interpretationMasters()
      .then(setList)
      .catch((e) => setMessage(e.message));
  }, []);
  async function open(id) {
    if (dirty && !window.confirm("Discard unsaved interpretation changes?"))
      return;
    setBusy(true);
    setMessage("");
    try {
      setMaster(await api.interpretationMasters(id));
      setDirty(false);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    try {
      await api.interpretationMasters(master.id, {
        revision: master.revision,
        interpretations: master.interpretations,
      });
      setDirty(false);
      setMaster(await api.interpretationMasters(master.id));
      setMessage("Defaults saved for future bookings.");
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="lis-master">
      <h3>Interpretation defaults</h3>
      <input
        type="search"
        placeholder="Find a test or panel by name, short name or category"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <select
        size={5}
        disabled={busy}
        aria-label="Choose investigation"
        value={master?.id || ""}
        onChange={(e) => open(e.target.value)}
      >
        {list
          .filter((t) =>
            [t.name, t.category, t.shortName]
              .join(" ")
              .toLowerCase()
              .includes(filter.toLowerCase()),
          )
          .map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · {t.category} · {t.id.slice(-6)}
            </option>
          ))}
      </select>
      {master && (
        <fieldset key={master.id} disabled={busy}>
          <h3>{master.name}</h3>
          <Interpretations
            hasParameters
            templates={master.interpretations}
            onChange={(interpretations) => {
              setMaster({ ...master, interpretations });
              setDirty(true);
              setMessage("");
            }}
          />
          <button type="button" disabled={!dirty || busy} onClick={save}>
            Save defaults
          </button>
        </fieldset>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
