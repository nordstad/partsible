import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAccountContext } from '../contexts/useAccountContext';
import CatalogPage from './CatalogPage';
import { focusDestination } from '../utils/focusDestination';
import { TimberPreview } from './MaterialPreviews';
import StockSketch from './StockSketch';
import { formatMillimetres as mm } from '../utils/measurements';

const DOCS_URL = 'https://docs.partsible.com/';

const sections = [
  { id: 'getting-started', title: 'help.sectionGettingStarted' },
  { id: 'choose-tool', title: 'help.sectionChooseTool' },
  { id: 'tile-layout', title: 'help.sectionTileLayout' },
  { id: 'results', title: 'help.sectionResults' },
  { id: 'plans-projects', title: 'help.sectionPlansProjects' },
  { id: 'troubleshooting', title: 'help.sectionTroubleshooting' },
];

const FullDocsLink = ({ t }) => (
  <a href={DOCS_URL} target="_blank" rel="noopener noreferrer" className="btn">
    {t('help.fullDocumentation')}
  </a>
);

const CutExample = () => {
  const { t } = useTranslation();
  const [kerf, setKerf] = useState(3);
  const parts = [1540, 1540, 390];
  const remaining = 3600 - parts.reduce((sum, length) => sum + length + kerf, 0);
  return <figure className="cut-example">
    <div>
      <b>{t('workspace.example')} · {mm(3600)} mm</b>
      <label>{t('help.kerf')} · {kerf} mm
        <input type="range" min="1" max="12" value={kerf} onChange={event => setKerf(+event.target.value)} />
      </label>
    </div>
    <div className="example-board">
      {parts.map((length, i) => <span key={i} style={{ width: `${100 * (length + kerf) / 3600}%` }}>
        {mm(length)}<i style={{ width: `${100 * kerf / (length + kerf)}%` }} />
      </span>)}
    </div>
    <figcaption aria-live="polite">{t('workspace.remaining', { length: remaining })}</figcaption>
  </figure>;
};

const HelpPage = () => {
  const accountContext = useAccountContext();
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const requestedSection = location.hash.slice(1);
  const destination = sections.some(({ id }) => id === requestedSection)
    ? requestedSection
    : 'getting-started';
  const [activeSection, setActiveSection] = useState(destination);

  useEffect(() => {
    setActiveSection(destination);
    if (requestedSection !== destination) return;
    const section = document.getElementById(destination);
    focusDestination(section?.querySelector('h1, h2') || section);
  }, [destination, requestedSection]);

  useEffect(() => {
    const topics = sections.map(({ id }) => document.getElementById(id));
    const header = document.querySelector('.app-nav');
    const update = () => {
      const top = (header?.offsetHeight || 0) + 60;
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const current = atEnd ? topics.at(-1) : topics.findLast(topic => topic.getBoundingClientRect().top <= top);
      setActiveSection(current?.id || sections[0].id);
    };
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <CatalogPage bodyClassName="workbench workspace help-page">
    <div className="grid gap-x-9 gap-y-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <select className="form-select lg:hidden" aria-label={t('help.contents')} value={activeSection}
        onChange={event => {
          const id = event.target.value;
          if (id === requestedSection) focusDestination(document.getElementById(id).querySelector('h1,h2'));
          else navigate(`/help#${id}`);
        }}>
        {sections.map(section => <option key={section.id} value={section.id}>{t(section.title)}</option>)}
      </select>
      <div className="hidden lg:block">
        <div className="lg:sticky lg:top-[calc(var(--app-nav-height,0px)+20px)]">
          <div className="section-rule">
            <h2 className="section-title">{t('help.contents')}</h2>
          </div>
          <nav aria-label={t('help.contents')}>
            {sections.map((section) => (
              <Link
                key={section.id}
                to={`/help#${section.id}`}
                className="help-entry"
                data-current={activeSection === section.id ? 'true' : undefined}
                aria-current={activeSection === section.id ? 'location' : undefined}
                onClick={() => focusDestination(document.getElementById(section.id)?.querySelector('h1, h2'))}
              >
                <span className="help-entry-title">{t(section.title)}</span>
              </Link>
            ))}
          </nav>
          <p className="synthetic" style={{ marginTop: '14px' }}>
            {t('help.quickReference')}
          </p>
          <div style={{ marginTop: '18px' }}>
            <FullDocsLink t={t} />
          </div>
        </div>
      </div>

      <div className="help-prose" style={{ minWidth: 0 }}>
        <section id="getting-started" className="help-section">
          <h1>{t('help.startTitle')}</h1>
          <p>
            {t('help.startIntro')}
          </p>
          <div className="help-steps">
            <div>
            <strong>{t('help.threeSteps')}</strong>
            <ol>
              <li>{t('help.startStepOne')}</li>
              <li>{t('help.startStepTwo')}</li>
              <li>{t('help.startStepThree')}</li>
            </ol>
            </div>
            <TimberPreview width={95} thickness={45} kerf={3} />
          </div>
          <p>
            {t('help.fullDocsIntro')}
          </p>
        </section>

        <section id="choose-tool" className="help-section">
          <div className="section-rule">
            <h2 className="section-title">{t('help.chooseTitle')}</h2>
          </div>
          <table className="cat-table">
            <thead>
              <tr><th>{t('help.tableTool')}</th><th>{t('help.tableUse')}</th><th>{t('help.tableInput')}</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><Link to="/cutting"><StockSketch kind="board" />{t('common.boardCutting')}</Link></td>
                <td style={{ textAlign: 'left' }}>{t('help.boardUse')}</td>
                <td>{t('help.boardInput')}</td>
              </tr>
              <tr>
                <td><Link to="/sheet-cutting"><StockSketch kind="sheet" />{t('common.sheetCutting')}</Link></td>
                <td style={{ textAlign: 'left' }}>{t('help.sheetUse')}</td>
                <td>{t('help.sheetInput')}</td>
              </tr>
              <tr>
                <td><Link to="/tile-layout"><StockSketch kind="tile" />{t('common.tileLayout')}</Link></td>
                <td style={{ textAlign: 'left' }}>{t('help.tileUse')}</td>
                <td>{t('help.tileInput')}</td>
              </tr>
              <tr>
                <td><Link to="/wallpaper"><StockSketch kind="wallpaper" />{t('common.wallpaperPlanner')}</Link></td>
                <td style={{ textAlign: 'left' }}>{t('help.wallpaperUse')}</td>
                <td>{t('help.wallpaperInput')}</td>
              </tr>
              <tr>
                <td><Link to="/model-cutlist"><svg viewBox="0 0 96 64" className="stock-sketch" aria-hidden="true" fill="none" stroke="currentColor">
                  <path d="M12 17 43 5l40 14-31 13Z" fill="#d4ab78" /><path d="M12 17v27l40 14V32m0 26 31-13V19M12 44l31-13 40 14M43 31V5" />
                </svg>{t('common.modelCutlist')}</Link></td>
                <td style={{ textAlign: 'left' }}>{t('help.modelUse')}</td>
                <td>{t('help.modelInput')}</td>
              </tr>
            </tbody>
          </table>
          {accountContext.context === 'lite' && <p><Link to="/ai">{t('ai.title')}</Link> · {t('ai.description')}</p>}
          <p>
            {t('help.chooseIntro')}
          </p>
          <h3>{t('boardUi.helpTitle')}</h3>
          <p>{t('boardUi.helpLimits')}</p>
          <p>{t('boardUi.helpCosts')}</p>
        </section>

        <section id="tile-layout" className="help-section">
          <div className="section-rule">
            <h2 className="section-title">{t('help.tileTitle')}</h2>
          </div>
          <p>
            {t('help.tileIntro')}
          </p>
          <div className="help-grid">
            <div>
                <h3>{t('help.surfaceTitle')}</h3>
                <p>{t('help.surfaceText')}</p>
            </div>
            <div>
                <h3>{t('help.jointTitle')}</h3>
                <p>{t('help.jointText')}</p>
            </div>
            <div>
                <h3>{t('help.bondTitle')}</h3>
                <p>{t('help.bondText')}</p>
            </div>
            <div>
                <h3>{t('help.openingsTitle')}</h3>
                <p>{t('help.openingsText')}</p>
            </div>
            <div>
                <h3>{t('help.candidatesTitle')}</h3>
                <p>{t('help.candidatesText')}</p>
            </div>
            <div>
                <h3>{t('help.templatesTitle')}</h3>
                <p>{t('help.templatesText')}</p>
            </div>
          </div>
        </section>

        <section id="results" className="help-section">
          <div className="section-rule">
            <h2 className="section-title">{t('help.resultsTitle')}</h2>
          </div>
          <CutExample />
          <table className="cat-table">
            <tbody>
              <tr><td>{t('help.cutPlan')}</td><td style={{ textAlign: 'left' }}>{t('help.cutPlanText')}</td></tr>
              <tr><td>{t('help.kerf')}</td><td style={{ textAlign: 'left' }}>{t('help.kerfText')}</td></tr>
              <tr><td>{t('help.offcut')}</td><td style={{ textAlign: 'left' }}>{t('help.offcutText')}</td></tr>
              <tr><td>{t('help.efficiency')}</td><td style={{ textAlign: 'left' }}>{t('help.efficiencyText')}</td></tr>
              <tr><td>{t('help.cost')}</td><td style={{ textAlign: 'left' }}>{t('help.costText')}</td></tr>
            </tbody>
          </table>
          <div className="help-callout help-callout-warning">
            <strong>{t('help.beforeCutting')}</strong>
            <p>{t('help.beforeCuttingText')}</p>
          </div>
          <p>
            {t('help.saveIntro', accountContext)}
          </p>
        </section>

        <section id="plans-projects" className="help-section">
          <div className="section-rule">
            <h2 className="section-title">{t('help.plansProjectsTitle')}</h2>
          </div>
          <p>{t('help.plansDefinition')}</p>
          <p>{t('ui.projectInfo')} {t('help.plansShopping')}</p>
          <div className="help-callout">
            <strong>{t('help.plansSteps')}</strong>
            <ol>
              <li>{t('help.plansStepOne')}</li>
              <li>{t('help.plansStepTwo')}</li>
              <li>{t('help.plansStepThree')}</li>
              <li>{t('help.plansStepFour')}</li>
            </ol>
          </div>
        </section>

        <section id="troubleshooting" className="help-section">
          <div className="section-rule">
            <h2 className="section-title">{t('help.troubleshootingTitle')}</h2>
          </div>
          <div className="help-faq">
            <div><h3>{t('help.partsFailTitle')}</h3><p>{t('help.partsFailText')}</p></div>
            <div><h3>{t('help.wasteTitle')}</h3><p>{t('help.wasteText')}</p></div>
            <div><h3>{t('help.uploadTitle')}</h3><p>{t('help.uploadText')}</p></div>
            <div><h3>{t('help.saveFailTitle')}</h3><p>{t('help.saveFailText', accountContext)}</p></div>
          </div>
          <p>
            {t('help.troubleshootingIntro')}
          </p>
          <FullDocsLink t={t} />
        </section>
      </div>
    </div>
    </CatalogPage>
  );
};

export default HelpPage;
