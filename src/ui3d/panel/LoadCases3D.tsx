import { useState } from 'react';
import {
  addCombination,
  addLoadCase,
  applyCombinationTemplate,
  CASE_TYPE_LABELS,
  CASE_TYPES,
  caseOf,
  combinationFormula,
  deleteCombination,
  deleteLoadCase,
  projectCases,
  projectCombinations,
  selfWeightCaseOf,
  updateCombination,
  updateLoadCase,
} from '../../model3d';
import type { CombinationKind, LoadCaseType, Project3D } from '../../model3d';
import { NumberField, Row, TextField } from '../fields3d';
import { useStore3D } from '../store';

/**
 * Load cases and combinations: add, rename, retype and delete cases, choose the case new
 * loads go to, show or hide loads by case, and write combinations by hand or from the
 * IS 800:2007 Table 4 templates.
 */
export function LoadCases3D() {
  const { state, dispatch } = useStore3D();
  const project = state.project;
  const cases = projectCases(project);
  const combos = projectCombinations(project);
  const [notes, setNotes] = useState<string[]>([]);
  const edit = (next: Project3D) => dispatch({ type: 'edit', project: next });
  const hidden = new Set(state.view.hiddenCases);
  const active = cases.some((c) => c.id === state.toolOptions.loadCase)
    ? state.toolOptions.loadCase
    : cases[0].id;
  const counts = new Map<string, number>();
  for (const load of project.loads) {
    const id = caseOf(project, load);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  return (
    <div className="load-cases">
      <h3>Load cases</h3>
      <div className="table-scroll">
        <table className="data compact" aria-label="Load cases">
          <thead>
            <tr>
              <th title="Show this case's loads in the view">Show</th>
              <th>Name</th>
              <th>Type</th>
              <th>Loads</th>
              <th aria-label="Delete" />
            </tr>
          </thead>
          <tbody>
            {cases.map((c) => (
              <tr key={c.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Show the loads of ${c.name}`}
                    checked={!hidden.has(c.id)}
                    onChange={(e) =>
                      dispatch({
                        type: 'view',
                        view: {
                          hiddenCases: e.target.checked
                            ? state.view.hiddenCases.filter((id) => id !== c.id)
                            : [...state.view.hiddenCases, c.id],
                        },
                      })
                    }
                  />
                </td>
                <td>
                  <TextField
                    label={`Name of load case ${c.id}`}
                    value={c.name}
                    onCommit={(name) => edit(updateLoadCase(project, c.id, { name }))}
                  />
                </td>
                <td>
                  <select
                    aria-label={`Type of ${c.name}`}
                    value={c.type}
                    onChange={(e) =>
                      edit(updateLoadCase(project, c.id, { type: e.target.value as LoadCaseType }))
                    }
                  >
                    {CASE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {CASE_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{counts.get(c.id) ?? 0}</td>
                <td>
                  <button
                    type="button"
                    className="ghost danger"
                    aria-label={`Delete load case ${c.name} and its loads`}
                    title={
                      cases.length > 1
                        ? 'Delete this case and its loads (Undo restores them)'
                        : 'A model needs at least one load case'
                    }
                    disabled={cases.length <= 1}
                    onClick={() => edit(deleteLoadCase(project, c.id))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="button-row">
        <select
          aria-label="Type of the new load case"
          defaultValue=""
          onChange={(e) => {
            const type = e.target.value as LoadCaseType;
            if (!type) return;
            const added = addLoadCase(project, type);
            edit(added.project);
            dispatch({ type: 'toolOptions', options: { loadCase: added.id } });
            e.target.value = '';
          }}
        >
          <option value="" disabled>
            + Add load case…
          </option>
          {CASE_TYPES.map((t) => (
            <option key={t} value={t}>
              {CASE_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <Row label="New loads go to" hint="Load case the load tool adds loads to">
        <select
          aria-label="Load case for new loads"
          value={active}
          onChange={(e) => dispatch({ type: 'toolOptions', options: { loadCase: e.target.value } })}
        >
          {cases.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Self-weight" hint="Self-weight of every element, gravity along −Y">
        <span className="inline-pair">
          <label className="inline">
            <input
              type="checkbox"
              aria-label="Include self-weight"
              checked={project.selfWeight}
              onChange={(e) => edit({ ...project, selfWeight: e.target.checked })}
            />
            in
          </label>
          <select
            aria-label="Load case of the self-weight"
            value={selfWeightCaseOf(project)}
            disabled={!project.selfWeight}
            onChange={(e) => edit({ ...project, selfWeightCase: e.target.value })}
          >
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </span>
      </Row>

      <h3>Combinations</h3>
      <div className="button-row">
        <button
          type="button"
          className="primary"
          title="Replace the combinations with the IS 800:2007 Table 4 limit-state set for these case types (Undo restores the old ones)"
          onClick={() => {
            const applied = applyCombinationTemplate(project);
            setNotes(applied.notes);
            if (applied.project !== project) edit(applied.project);
          }}
        >
          Generate IS 800 combinations
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => edit(addCombination(project, 'strength').project)}
        >
          + Strength
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => edit(addCombination(project, 'service').project)}
        >
          + Service
        </button>
      </div>
      {notes.map((n) => (
        <p key={n} className="warning">
          {n}
        </p>
      ))}
      {combos.length === 0 ? (
        <p className="muted">
          No combinations: the design check and the deflection check use each load case as it is.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data compact combinations" aria-label="Load combinations">
            <thead>
              <tr>
                <th>Name</th>
                <th>Limit</th>
                {cases.map((c) => (
                  <th key={c.id} title={`Factor on ${c.name}`}>
                    {c.name}
                  </th>
                ))}
                <th aria-label="Delete" />
              </tr>
            </thead>
            <tbody>
              {combos.map((combo) => (
                <tr key={combo.id}>
                  <td>
                    <TextField
                      label={`Name of combination ${combo.id}`}
                      value={combo.name}
                      onCommit={(name) => edit(updateCombination(project, combo.id, { name }))}
                    />
                  </td>
                  <td>
                    <select
                      aria-label={`Limit state of ${combo.name}`}
                      value={combo.kind}
                      onChange={(e) =>
                        edit(
                          updateCombination(project, combo.id, {
                            kind: e.target.value as CombinationKind,
                          }),
                        )
                      }
                    >
                      <option value="strength">ULS</option>
                      <option value="service">SLS</option>
                    </select>
                  </td>
                  {cases.map((c) => (
                    <td key={c.id}>
                      <NumberField
                        label={`Factor on ${c.name} in ${combo.name}`}
                        value={combo.factors[c.id] ?? 0}
                        width={58}
                        onCommit={(f) => {
                          const factors = { ...combo.factors };
                          if (f === 0) delete factors[c.id];
                          else factors[c.id] = f;
                          edit(updateCombination(project, combo.id, { factors }));
                        }}
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="ghost danger"
                      aria-label={`Delete combination ${combo.name}`}
                      onClick={() => edit(deleteCombination(project, combo.id))}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {combos.length > 0 && (
        <p className="muted small">
          {combos
            .map((c) => `${c.name} = ${combinationFormula(project, c.factors)}`)
            .slice(0, 3)
            .join(' · ')}
          {combos.length > 3 ? ' · …' : ''}
        </p>
      )}
      <p className="muted">
        Combinations add the cases with their factors (linear superposition): the stiffness is
        factorised once and each case is one more solve. The IS 800 check runs on every ULS
        combination and reports the governing one; deflections are checked under the SLS
        combinations. The template follows IS 800:2007 Table 4 (cl. 5.3.3): 1.5 (DL + LL); 1.2 (DL +
        LL) ± 0.6 WL; 1.2 (DL + LL ± WL); 1.5 (DL ± WL); 0.9 DL ± 1.5 WL where dead load relieves
        (footnote 2); the same with EL; and DL + LL, DL + 0.8 LL ± 0.8 WL/EL, DL ± WL/EL at service.
        With several live cases each leads in turn and the others take the accompanying factor
        (1.05, or 0.53 with 1.2 WL/EL). Accidental and erection combinations are not generated; add
        them by hand. Choose which results to show with the picker above the view.
      </p>
    </div>
  );
}
