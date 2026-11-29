/*
  Add or edit one catalogue entry. A new entry picks a type and size; an
  existing one keeps both (they make up its identity) and edits the rest.
*/

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FREE_TEXT_TYPE, detailOptions, labelIn, typesOfKind } from '../utils/catalogue';
import { detailsPayload, emptyForm, formProblem, newEntryPayload } from '../utils/catalogueAdmin';
import FormField, { FormLegend } from './FormField';
import { focusDestination } from '../utils/focusDestination';

const OptionChecks = ({ legend, options, value, onChange, language }) => {
  const { t } = useTranslation();
  return (
  <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
    <legend className="form-label">{legend}{' '}<span className="opt-mark">{t('formUi.optionalMark')}</span></legend>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
      {options.map((option) => (
        <label key={option.key} style={{ display: 'flex', gap: '6px', alignItems: 'center', fontSize: '13.5px' }}>
          <input
            type="checkbox"
            checked={value.includes(option.key)}
            onChange={(e) => onChange(e.target.checked ? [...value, option.key] : value.filter((key) => key !== option.key))}
          />
          {labelIn(option.labels, language)}
        </label>
      ))}
    </div>
  </fieldset>
  );
};

const CatalogueEntryForm = ({ catalogue, initial, creating, busy, error, onSubmit, onCancel }) => {
  const { t, i18n } = useTranslation();
  const idBase = useId().replace(/:/g, '');
  const [form, setForm] = useState(initial || emptyForm());
  const [problem, setProblem] = useState(null);
  const [referencesOpen, setReferencesOpen] = useState(!!initial?.sources || !!initial?.note);
  const heading = useRef(null);
  const formRef = useRef(null);
  useEffect(() => { focusDestination(heading.current, { behavior: 'instant' }); }, []);
  useEffect(() => {
    if (problem) focusDestination(formRef.current?.querySelector('[aria-invalid="true"]'));
  }, [problem]);
  const set = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (problem === field) setProblem(null);
  };

  const types = typesOfKind(catalogue, form.kind).filter((type) => type.key !== FREE_TEXT_TYPE[form.kind]);
  const board = form.kind === 'board';
  const applies = new Set(catalogue.types.find((type) => type.key === form.type)?.details || []);

  const submit = (event) => {
    event.preventDefault();
    const found = formProblem(form, { creating });
    setProblem(found);
    if (found === 'sources') setReferencesOpen(true);
    if (!found) onSubmit(creating ? newEntryPayload(form) : detailsPayload(form));
  };

  const field = (name, label, props = {}) => (
    <FormField label={label} required={['thickness', 'width'].includes(name)} optional={!['thickness', 'width'].includes(name)}>
      <input
        id={`${idBase}-${name}`}
        className={`form-input${problem === name ? ' form-input-error' : ''}`}
        aria-invalid={problem === name || undefined}
        aria-describedby={problem === name ? `${idBase}-error` : undefined}
        value={form[name]}
        onChange={(e) => set(name, e.target.value)}
        {...props}
      />
    </FormField>
  );

  return (
    <form ref={formRef} onSubmit={submit} className="admin-product-editor" aria-label={creating ? t('catalogueAdmin.addTitle') : t('catalogueAdmin.editTitle')}>
      <h3 ref={heading} tabIndex={-1}>{t(creating ? 'catalogueAdmin.addTitle' : 'catalogueAdmin.editTitle')}</h3>
      <fieldset disabled={busy}>
      <FormLegend />
      {creating && (
        <div className="admin-product-fields">
          <FormField label={t('catalogueAdmin.kind')} required>
            <select
              id={`${idBase}-kind`}
              className="form-select"
              value={form.kind}
              onChange={(e) => { setForm({ ...emptyForm(e.target.value), note: form.note }); setProblem(null); }}
            >
              <option value="board">{t('catalogueAdmin.board')}</option>
              <option value="sheet">{t('catalogueAdmin.sheet')}</option>
            </select>
          </FormField>
          <FormField label={t('catalogueAdmin.type')} required>
            <select
              id={`${idBase}-type`}
              className={`form-select${problem === 'type' ? ' form-input-error' : ''}`}
              aria-invalid={problem === 'type' || undefined}
              aria-describedby={problem === 'type' ? `${idBase}-error` : undefined}
              value={form.type}
              onChange={(e) => set('type', e.target.value)}
            >
              <option value="">{t('catalogueAdmin.chooseType')}</option>
              {types.map((type) => <option key={type.key} value={type.key}>{labelIn(type.labels, i18n.language)}</option>)}
            </select>
          </FormField>
          {field('thickness', t('catalogueAdmin.thickness'), { inputMode: 'decimal' })}
          {board && field('width', t('catalogueAdmin.width'), { inputMode: 'decimal' })}
        </div>
      )}

      <h4>{t('adminUi.dimensionsStock')}</h4>
      {board ? (
        <div className="admin-stock-fields">
          {field('lengths', t('catalogueAdmin.lengths'), { placeholder: '2400, 3000, 3600' })}
          {field('maxLength', t('catalogueAdmin.maxLength'), { inputMode: 'numeric' })}
        </div>
      ) : (
        field('formats', t('catalogueAdmin.formats'), { placeholder: '1220x2440, 1200x2500' })
      )}

      {applies.size > 0 ? (
        <>
          <OptionChecks legend={t('productUi.species')} options={detailOptions(catalogue, 'species')} value={form.species} onChange={(v) => set('species', v)} language={i18n.language} />
          <OptionChecks legend={t('productUi.treatment')} options={detailOptions(catalogue, 'treatment')} value={form.treatments} onChange={(v) => set('treatments', v)} language={i18n.language} />
          <OptionChecks legend={t('productUi.profile')} options={detailOptions(catalogue, 'profile')} value={form.profiles} onChange={(v) => set('profiles', v)} language={i18n.language} />
          {field('grades', t('catalogueAdmin.grades'), { placeholder: 'C14, C24' })}
        </>
      ) : null}

      <details className="admin-references" open={referencesOpen} onToggle={event => setReferencesOpen(event.currentTarget.open)}>
      <summary>{t('adminUi.sourcesNotes')}</summary>
      <FormField label={t('catalogueAdmin.sources')} optional>
        <textarea
          id={`${idBase}-sources`}
          className={`form-input${problem === 'sources' ? ' form-input-error' : ''}`}
          aria-invalid={problem === 'sources' || undefined}
          aria-describedby={problem === 'sources' ? `${idBase}-error` : undefined}
          rows={2}
          value={form.sources}
          onChange={(e) => set('sources', e.target.value)}
          placeholder="https://"
        />
      </FormField>
      {field('note', t('productUi.note'), { maxLength: 200 })}
      </details>

      {(problem || error) && (
        <div id={`${idBase}-error`} className="alert-danger" role="alert">
          {problem ? ['thickness', 'width', 'lengths', 'maxLength', 'formats'].includes(problem)
            ? t('measurementUi.whole', { min: 1 })
            : t(`catalogueAdmin.problem.${problem}`) : error}
        </div>
      )}
      <div className="admin-access-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>{creating ? t('catalogueAdmin.add') : t('catalogueAdmin.save')}</button>
        <button type="button" className="btn" disabled={busy} onClick={onCancel}>{t('ui.cancel')}</button>
      </div>
      </fieldset>
    </form>
  );
};

export default CatalogueEntryForm;
