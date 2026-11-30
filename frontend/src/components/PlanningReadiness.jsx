const PlanningReadiness = ({ id, ready, title, children, action, className = 'board-readiness' }) => (
  <section className={`${className}${ready ? ' is-ready' : ''}`} aria-labelledby={id}>
    <div>
      <h2 id={id}><span aria-hidden="true">{ready ? '✓' : '○'}</span>{title}</h2>
      {children}
    </div>
    <div className="board-readiness-action">{action}</div>
  </section>
);

export default PlanningReadiness;
