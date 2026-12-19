import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import skill from '../../../../skills/partsible/SKILL.md?raw';
import { draftRoutes, useProjectDraft } from '../../contexts/ProjectDraft';
import { MAX_DRAFT_BYTES, parseProjectDraft } from '../../utils/projectDraft';
import { focusDestination } from '../../utils/focusDestination';
import CatalogPage from '../CatalogPage';
import Disclosure from '../Disclosure';
import { downloadBackup } from './downloadBackup';
import './UseWithAI.css';

const instructions = skill.replace(/^---\r?\n[\s\S]*?\r?\n---\s*/, '');
const example = instructions.match(/```json\r?\n([\s\S]*?)\r?\n```/)[1];
const supplierTemplate = instructions.match(/```yaml\r?\n([\s\S]*?)\r?\n```/)[1];
const install = 'npx skills add nordstad/partsible --skill partsible';
const titles = { board: 'home.boardTitle', sheet: 'home.sheetTitle', tile: 'home.tileTitle', wallpaper: 'home.wallpaperTitle' };

function Backup() {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const save = async () => {
    setStatus('pending');
    try { await downloadBackup(); setStatus('started'); }
    catch { setStatus('failed'); }
  };
  return <section className="ai-backup">
    <h2>{t('ai.backup')}</h2>
    <p>{t('ai.backupHelp')}</p>
    <div className="ai-actions">
      <button type="button" className="btn" disabled={status === 'pending'} onClick={save}>{t('lite.backup.export')}</button>
      <span role="status">{status === 'started' ? t('ai.checkDownload') : status === 'failed' && t('lite.backup.exportFailed')}</span>
    </div>
  </section>;
}

function CopyText({ label, text }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  useEffect(() => { setStatus(''); }, [text]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch { setStatus('manual'); }
  };
  return <>
    <div className="ai-actions">
      <button className="btn-primary" type="button" onClick={copy}>{label}</button>
      <span role="status">{status && t(`ai.${status}`)}</span>
    </div>
    {status === 'manual' && <textarea className="form-input" aria-label={label} readOnly rows={5}
      value={text} onFocus={event => event.target.select()} />}
  </>;
}

function StockSummary({ plan }) {
  const { t } = useTranslation();
  if (!['board', 'sheet'].includes(plan.type)) return null;
  const sizes = plan.stockLengths || plan.stockSizes?.map(({ width, height }) => `${width} × ${height}`);
  return <p>{sizes ? t('ai.stock', { sizes: sizes.join(', ') }) : t('ai.missingStock')}</p>;
}

function Review({ draft, onEdit }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const heading = useRef(null);
  useEffect(() => { focusDestination(heading.current); }, []);
  return <section>
    <h2 ref={heading}>{draft.name}</h2>
    <p>{t('ai.reviewHelp')}</p>
    <ul className="ai-plans">
      {draft.plans.map((plan, index) => <li key={index}>
        <div>
          <strong>{plan.name}</strong>
          <p>{[t(titles[plan.type]), plan.material, plan.thickness && (plan.type === 'board' && plan.width
            ? `${plan.thickness} × ${plan.width} mm` : `${plan.thickness} mm`)].filter(Boolean).join(' · ')}</p>
          <StockSummary plan={plan} />
        </div>
        <button type="button" className="btn-primary" aria-label={t('ai.openNamed', { name: plan.name })}
          onClick={() => navigate(draftRoutes[plan.type], { state: { draftId: draft.id, index } })}>
          {t('ai.openPlan')} →
        </button>
      </li>)}
    </ul>
    <p>{t('ai.temporary')}</p>
    <div className="ai-actions">
      <button type="button" className="btn-text" onClick={() => onEdit(draft.source)}>{t('ai.edit')}</button>
      <button type="button" className="btn-text" onClick={() => onEdit('')}>{t('ai.clear')}</button>
    </div>
  </section>;
}

export default function UseWithAI() {
  const { t } = useTranslation();
  const { draft, setDraft } = useProjectDraft();
  const [prompt, setPrompt] = useState('');
  const promptInput = useRef(null);
  const addIdea = type => {
    const idea = t(`ai.ideas.${type}.text`);
    setPrompt(previous => [previous.trimEnd(), idea].filter(Boolean).join('\n\n'));
    promptInput.current.focus();
  };
  const [source, setSource] = useState('');
  const [error, setError] = useState(null);
  const [reading, setReading] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const file = useRef(null), input = useRef(null), alert = useRef(null);
  const pending = useRef(null);
  useEffect(() => () => { pending.current = null; }, []);
  useEffect(() => { if (error) focusDestination(alert.current); }, [error]);

  const review = text => {
    try {
      const project = parseProjectDraft(text);
      setError(null);
      setDraft({ ...project, source: text, id: Date.now() });
    } catch (issue) {
      setSource(issue.reason === 'backupFile' ? '' : text);
      setError(issue);
    }
  };
  const openFile = async event => {
    const selected = event.target.files[0];
    event.target.value = '';
    if (!selected) return;
    if (selected.size > MAX_DRAFT_BYTES) return setError({ reason: 'large' });
    pending.current = selected;
    setReading(true);
    try {
      const text = await selected.text();
      if (pending.current !== selected) return;
      review(text);
    } catch { setError({ reason: 'readFailed' }); }
    finally { setReading(false); }
  };
  const edit = text => {
    setDraft(null);
    setSource(text);
    requestAnimationFrame(() => input.current?.focus());
  };

  return <CatalogPage title={t('ai.title')} bodyClassName="ai-page">
    <h1 className="step-h1">{t('ai.title')}</h1>
    {draft ? <Review draft={draft} onEdit={edit} /> : <>
      <p className="step-lede">{t('ai.intro')}</p>
      <div className="ai-columns">
        <section>
          <h2>{t('ai.start')}</h2>
          <p id="prompt-help">{t('ai.how')}</p>
          <label htmlFor="ai-prompt">{t('ai.prompt')}</label>
          <textarea ref={promptInput} id="ai-prompt" className="form-input" rows={5}
            autoComplete="off" spellCheck={false} aria-describedby="prompt-help" placeholder={t('ai.placeholder')}
            value={prompt} onChange={event => setPrompt(event.target.value)} />
          <div className="ai-ideas">
            <span>{t('ai.addIdea')}</span>
            {Object.keys(titles).map(type => <button key={type} type="button" className="btn-text"
              onClick={() => addIdea(type)}>{t(`ai.ideas.${type}.title`)}</button>)}
          </div>
          <CopyText label={t(prompt.trim() ? 'ai.copyBoth' : 'ai.copy')}
            text={prompt.trim() ? `${instructions.trimEnd()}\n\n## My request\n\n${prompt.trim()}\n\nFor a project, prepare a Partsible draft. Ask about missing measurements and local stock first.` : instructions} />
          <p>{t('ai.privacy')}</p>
          <a className="btn-text" href="https://docs.partsible.com/guide/use-with-ai/" target="_blank" rel="noopener noreferrer">{t('ai.guide')} ↗</a>
        </section>
        <section>
          <h2>{t('ai.import')}</h2>
          <p id="draft-help">{t('ai.importHelp')}</p>
          <label htmlFor="draft-text">{t('ai.input')}</label>
          <textarea ref={input} id="draft-text" className={`form-input${error ? ' form-input-error' : ''}`} rows={5}
            autoComplete="off" spellCheck={false} aria-invalid={!!error} disabled={reading}
            aria-describedby={error ? 'draft-help draft-error' : 'draft-help'} value={source}
            onChange={event => { setSource(event.target.value); setError(null); }} />
          {error && <p ref={alert} id="draft-error" role="alert">{t(`ai.${error.reason || 'readFailed'}`, error.values)}</p>}
          <div className="ai-actions">
            <button type="button" className="btn-accent" disabled={reading} onClick={() => review(source)}>{t('ai.review')}</button>
            <button type="button" className="btn-text" disabled={reading} onClick={() => file.current.click()}>{t('ai.file')}</button>
            {!source.trim() && <button type="button" className="btn-text" disabled={reading} onClick={() => review(example)}>{t('ai.tryExample')}</button>}
            <input ref={file} hidden type="file" accept=".partsible,.json,application/json" onChange={openFile} />
          </div>
        </section>
      </div>
      <Disclosure title={t('ai.advanced')} open={advanced} onToggle={() => setAdvanced(!advanced)}>
        <p>{t('ai.install')}</p>
        <code>{install}</code>
        <CopyText label={t('ai.copyCommand')} text={install} />
        <a className="btn-text" download="SKILL.md" href={`data:text/markdown;charset=utf-8,${encodeURIComponent(skill)}`}>{t('ai.download')}</a>
        <p>{t('ai.profileHelp')}</p>
        <a className="btn-text" download="supplier.example.yaml" href={`data:text/plain;charset=utf-8,${encodeURIComponent(supplierTemplate)}`}>{t('ai.profileDownload')}</a>
      </Disclosure>
    </>}
    <Backup />
  </CatalogPage>;
}
