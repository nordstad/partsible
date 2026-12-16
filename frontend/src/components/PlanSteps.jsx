/*
  Keep the rail short while retaining each step's summary in its accessible
  name and tooltip. Only steps with the required data are reachable.
*/

import { useTranslation } from 'react-i18next';
import { useLayoutEffect, useRef } from 'react';
import { focusDestination } from '../utils/focusDestination';
import { Tick } from './icons';

const PlanSteps = ({ steps, current, onSelect, disabled = false }) => {
  const { t } = useTranslation();
  const rail = useRef(null);
  const previous = useRef(current);
  useLayoutEffect(() => {
    const element = rail.current;
    const parent = element.parentElement;
    const update = () => parent.style.setProperty('--plan-steps-height', `${element.getBoundingClientRect().height}px`);
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      parent.style.removeProperty('--plan-steps-height');
    };
  }, []);
  useLayoutEffect(() => {
    if (previous.current !== current) {
      focusDestination(rail.current?.parentElement.querySelector('.step-view h1'));
      previous.current = current;
    }
  }, [current]);
  useLayoutEffect(() => {
    const element = rail.current;
    const reveal = () => {
      const selected = element?.querySelector('[aria-current="step"]')?.parentElement;
      if (!selected) return;
      const left = selected.offsetLeft, right = left + selected.offsetWidth;
      if (left < element.scrollLeft) element.scrollLeft = left;
      else if (right > element.scrollLeft + element.clientWidth) element.scrollLeft = right - element.clientWidth;
    };
    reveal();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(reveal) : null;
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [current, t]);
  return (
  <ol ref={rail} className="plan-steps" aria-label={t('ui.planProgress')}>
    {steps.map((step, index) => {
      const isCurrent = index === current;
      const reachable = step.reachable && !isCurrent && !disabled;
      const summary = isCurrent || step.reachable ? step.summary : step.locked;

      return (
        <li key={step.label} className="plan-step">
          <button
            type="button"
            className="plan-step-btn"
            title={summary}
            aria-label={`${index + 1} ${step.label}${summary ? ` · ${summary}` : ''}`}
            data-state={isCurrent ? 'current' : step.reachable ? 'done' : 'locked'}
            onClick={() => reachable && onSelect(index)}
            disabled={!reachable}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <span className="plan-step-no">{index < current ? <Tick size={14} /> : index + 1}</span>
            <span className="plan-step-label">{step.label}</span>
            <span className="sr-only">{summary}</span>
          </button>
        </li>
      );
    })}
  </ol>
  );
};

export default PlanSteps;
