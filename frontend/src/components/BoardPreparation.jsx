import { formatMillimetres as mm } from '../utils/measurements';
import { BoardSectionDrawing } from './MaterialPreviews';

// The same profile applies to every board, regardless of its cut lengths.
const BoardPreparation = ({ stock, result, t }) => {
  const finished = result.finished_profile;
  if (!finished || !result.cut_list?.length) return null;

  const thickness = stock.thickness - finished.thickness;
  const width = stock.width - finished.width;
  return (
    <section className="board-prep-plan">
      <div>
        <h2 className="section-title">{t('boardPrep.prepare', { count: result.cut_list.length })}</h2>
        <dl>
          {thickness > 0 && <div>
            <dt>{t('boardPrep.plane', { size: mm(finished.thickness) })}</dt>
            <dd>{t('boardPrep.faces', { amount: mm(thickness) })}</dd>
          </div>}
          {width > 0 && <div>
            <dt>{t('boardPrep.rip', { size: mm(finished.width) })}</dt>
            <dd>{t('boardPrep.edges', { amount: mm(width) })}</dd>
          </div>}
        </dl>
      </div>
      <BoardSectionDrawing stock={stock} finished={finished} />
    </section>
  );
};

export default BoardPreparation;
