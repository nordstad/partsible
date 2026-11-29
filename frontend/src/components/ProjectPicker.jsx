/*
  Which project a plan gets filed under. "New project…" is a value like any
  other: the page holds the name and makes the project when it saves the plan,
  so there is no separate create step to forget.

  Enter in the name field saves the plan — it submits the enclosing form, or
  calls `onSubmit` where the page has no form.
*/

import { useId, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import FormField from './FormField';

export const NEW_PROJECT = '__new__';

const ProjectPicker = ({ groups, value, onChange, newName, onNewNameChange, onSubmit, fallbackName, loading = false, error = false, onRetry, hint, createOnSaveHint, allowNone = false }) => {
  const { t } = useTranslation();
  const hintId = useId();
  const projectHintId = useId();
  const unavailable = loading || error;
  const selectRef = useRef(null);
  const retryRef = useRef(null);
  const retryFocus = useRef(false);
  useLayoutEffect(() => {
    if (loading || !retryFocus.current) return;
    retryFocus.current = false;
    (error ? retryRef.current : selectRef.current)?.focus();
  }, [loading, error]);

  return (
    <div>
      <FormField label={t('ui.project')} required>
        <select
          id="plan-project"
          ref={selectRef}
          className="form-select"
          value={unavailable ? '' : value}
          disabled={unavailable}
          aria-describedby={projectHintId}
          onChange={(e) => onChange(e.target.value)}
        >
          {unavailable ? <option value="">{t('boardSaveUi.projectsUnavailable')}</option> : groups.map((group) => (
            <option key={group.id} value={group.id}>{group.name}</option>
          ))}
          {!unavailable && <option value={NEW_PROJECT}>{t('ui.newProject')}</option>}
          {!unavailable && allowNone && <option value="">{t('auditUi.ungrouped')}</option>}
        </select>
      </FormField>
      <p id={projectHintId} className="synthetic" style={{ marginTop: '7px' }} role={unavailable ? 'status' : undefined}>
        {loading ? t('boardSaveUi.projectsLoading') : error ? t('boardSaveUi.projectsLoadFailed') : hint || t('ui.projectExplain')}
      </p>
      {error && <button ref={retryRef} type="button" className="btn-text" onClick={() => { retryFocus.current = true; onRetry(); }}>{t('boardSaveUi.retryProjects')}</button>}

      {!unavailable && value === NEW_PROJECT && (
        <div style={{ marginTop: '14px' }}>
          <FormField label={t('ui.newProjectName')} optional>
            <input
              type="text"
              className="form-input"
              value={newName}
              aria-describedby={hintId}
              onChange={(e) => onNewNameChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (e.currentTarget.form) e.currentTarget.form.requestSubmit();
                else onSubmit?.();
              }}
            />
          </FormField>
          <p id={hintId} className="synthetic" style={{ marginTop: '7px' }}>{t('documentUi.projectNameFallback', { name: fallbackName?.trim() || t('ui.defaultProjectName') })}{createOnSaveHint && ` ${createOnSaveHint}`}</p>
          {groups.length === 0 && !createOnSaveHint && <p className="synthetic" style={{ marginTop: '7px' }}>{t('ui.firstProjectHint')}</p>}
        </div>
      )}
    </div>
  );
};

export default ProjectPicker;
