import { Check, ShoppingBasket } from 'lucide-react';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Nutrition } from '../model';
import { DAILY_TARGETS, LEDGER_KEYS, LEDGER_LABELS, LEDGER_UNITS, ledgerTone, TARGET_LIMITS, validTargets } from './macros';
import { MealDrawer } from './MealDrawer';
import {
  eatOutSlot,
  emptySlot,
  MEAL_SLOTS,
  MEAL_SLOT_LABELS,
  recipeSlot,
  type DailyTargets,
  type MealSlotId,
  type WeekPlan,
} from './types';
import {
  averageLedger,
  defaultWeekPlan,
  emptyWeekPlan,
  formatDayLabel,
  isEmptyWeek,
  isoDate,
  ledgerRows,
  replaceSlot,
  resolveMeal,
  skippedDays,
  sumLedgers,
  weekLedgers,
} from './week';
import './planner.css';

function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

function useContainerNarrow(maxWidth: number): readonly [boolean, (node: HTMLDivElement | null) => void] {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const [narrow, setNarrow] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(`(max-width: ${maxWidth - 1}px)`).matches
      : false
  ));
  const apply = useCallback((width: number) => {
    if (width <= 0) return;
    // Stay collapsed a little past the breakpoint so a scrollbar cannot flip the week open and shut.
    setNarrow((current) => (current ? width < maxWidth + 16 : width < maxWidth));
  }, [maxWidth]);
  const setNode = useCallback((node: HTMLDivElement | null) => {
    nodeRef.current = node;
    if (!node) return;
    apply(node.getBoundingClientRect().width);
  }, [apply]);
  useLayoutEffect(() => {
    const node = nodeRef.current;
    if (!node) return undefined;
    apply(node.getBoundingClientRect().width);
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? node.getBoundingClientRect().width;
      apply(width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [apply]);
  return [narrow, setNode];
}

export function PlannerView({
  plan,
  onPlanChange,
  onOpenGrocery,
}: {
  readonly plan: WeekPlan;
  readonly onPlanChange: (plan: WeekPlan) => void;
  readonly onOpenGrocery: () => void;
}) {
  const today = isoDate(new Date());
  const targets = plan.targets ?? DAILY_TARGETS;
  const ledgers = useMemo(() => weekLedgers(plan), [plan]);
  const countedDays = useMemo(() => ledgers.filter((ledger) => !ledger.flex && ledger.loggedMeals > 0), [ledgers]);
  const average = useMemo(() => averageLedger(sumLedgers(countedDays), countedDays.length), [countedDays]);
  const [openDate, setOpenDate] = useState(() => plan.days.some((day) => day.date === today) ? today : plan.days[0]?.date ?? '');
  const [active, setActive] = useState<{ date: string; slotId: MealSlotId; mode: 'meal' | 'swap' | 'eat-out' }>();
  const [editingGoals, setEditingGoals] = useState(false);
  const [narrowDays, setWeekFrame] = useContainerNarrow(720);
  const empty = isEmptyWeek(plan);
  const skipped = skippedDays(plan);

  const activeDay = plan.days.find((day) => day.date === active?.date);
  const activeSlot = active && activeDay ? activeDay.slots[active.slotId] : undefined;
  const activeMeal = activeSlot?.kind === 'recipe' ? resolveMeal(activeSlot.recipeId) : undefined;
  const activeIndex = active ? plan.days.findIndex((day) => day.date === active.date) : -1;

  const replaceWeek = (next: WeekPlan, question: string) => {
    if (!empty && !window.confirm(question)) return;
    onPlanChange({ ...next, ...(plan.targets ? { targets: plan.targets } : {}) });
  };

  return (
    <div className={`planner${narrowDays ? ' is-narrow' : ''}`}>
      <section className="planner-hero">
        <p>{empty
          ? 'Add a meal to any day, or start from a sample week and swap what you don’t like.'
          : 'Tap a meal to see the recipe, swap it, or clear it. The plan repeats every week until you change it.'}</p>
        <div className="planner-hero__actions">
          {!empty && <button className="primary-button" type="button" onClick={onOpenGrocery}><ShoppingBasket aria-hidden="true" /> Grocery list for this week</button>}
          <button className="secondary-button" type="button" onClick={() => replaceWeek(defaultWeekPlan(), 'Replace your meals with the sample week?')}>Use the sample week</button>
          {!empty && <button className="secondary-button" type="button" onClick={() => replaceWeek(emptyWeekPlan(), 'Clear every meal this week?')}>Clear the week</button>}
        </div>
      </section>

      <section className="planner-goals" aria-label="Average day">
        <header>
          <h2>{empty ? 'Daily goals' : 'Average day'}</h2>
          <button className="guide-button" type="button" aria-expanded={editingGoals} onClick={() => setEditingGoals((open) => !open)}>{editingGoals ? 'Cancel' : 'Change goals'}</button>
        </header>
        {editingGoals
          ? <GoalForm targets={targets} onSave={(next) => { onPlanChange({ ...plan, targets: next }); setEditingGoals(false); }} />
          : empty ? <p className="planner-muted">Your goal is {formatNumber(targets.calories)} kcal and {formatNumber(targets.proteinG)} g protein a day.</p> : <Ledger nutrition={average} targets={targets} label="Average day" />}
        {!editingGoals && skipped && <p className="planner-muted">{skipped} left out because you’re eating out.</p>}
      </section>

      <div className="week-grid-frame" ref={setWeekFrame}>
      <div className="week-grid">
        {plan.days.map((day, index) => {
          const ledger = ledgers[index];
          const label = formatDayLabel(day.date, index);
          const open = openDate === day.date;
          const heading = (
            <>
              <strong>{label.weekday}{day.date === today ? <em>Today</em> : null}</strong>
              <span>{label.monthDay}</span>
              <small>{ledger.loggedMeals > 0 ? `${formatNumber(ledger.nutrition.calories)} kcal, ${formatNumber(ledger.nutrition.proteinG)} g protein` : 'Nothing planned'}</small>
            </>
          );
          return (
            <article className={`day-card${open ? ' is-open' : ''}${day.date === today ? ' is-today' : ''}`} key={day.date}>
              {narrowDays ? (
                <button className="day-card__toggle" type="button" aria-expanded={open} onClick={() => setOpenDate(open ? '' : day.date)}>
                  {heading}
                </button>
              ) : (
                <div className="day-card__toggle">{heading}</div>
              )}
              <div className="day-card__body">
                {MEAL_SLOTS.map((slotId) => {
                  const slot = day.slots[slotId];
                  const meal = slot.kind === 'recipe' ? resolveMeal(slot.recipeId) : undefined;
                  return (
                    <button
                      className={`slot-button${slot.kind === 'empty' ? ' is-empty' : ''}`}
                      type="button"
                      key={slotId}
                      onClick={() => setActive({ date: day.date, slotId, mode: slot.kind === 'empty' ? 'swap' : 'meal' })}
                    >
                      <span>{MEAL_SLOT_LABELS[slotId]}</span>
                      <strong>
                        {slot.kind === 'empty' && 'Add a meal'}
                        {slot.kind === 'eat-out' && 'Eating out'}
                        {meal && meal.title}
                        {slot.kind === 'recipe' && !meal && 'Recipe not found'}
                      </strong>
                      {meal && <small>{formatNumber(meal.nutrition.calories)} kcal, {formatNumber(meal.nutrition.proteinG, 0)} g protein</small>}
                      {slot.kind === 'eat-out' && <small>Not counted</small>}
                    </button>
                  );
                })}
                {ledger.loggedMeals > 0 && !ledger.flex && <Ledger nutrition={ledger.nutrition} targets={targets} label={`${label.weekday} totals`} />}
              </div>
            </article>
          );
        })}
      </div>
      </div>

      <p className="planner-muted">Numbers for packaged foods come from their labels, which change. Check the pack if you track closely.</p>

      {active && activeSlot && (
        <MealDrawer
          slotLabel={`${formatDayLabel(active.date, Math.max(0, activeIndex)).weekday} ${MEAL_SLOT_LABELS[active.slotId].toLowerCase()}`}
          slotId={active.slotId}
          meal={activeMeal}
          eatOutNote={activeSlot.kind === 'eat-out' ? activeSlot.note : undefined}
          mode={active.mode}
          onClose={() => setActive(undefined)}
          onSwap={(recipeId) => {
            onPlanChange(replaceSlot(plan, active.date, active.slotId, recipeSlot(recipeId)));
            setActive(undefined);
          }}
          onClear={() => {
            onPlanChange(replaceSlot(plan, active.date, active.slotId, emptySlot()));
            setActive(undefined);
          }}
          onEatOut={(note) => {
            onPlanChange(replaceSlot(plan, active.date, active.slotId, eatOutSlot(note)));
            setActive(undefined);
          }}
        />
      )}
    </div>
  );
}

function GoalForm({ targets, onSave }: { readonly targets: DailyTargets; readonly onSave: (targets: DailyTargets) => void }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(LEDGER_KEYS.map((key) => [key, String(targets[key])])));
  const [error, setError] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = validTargets(Object.fromEntries(LEDGER_KEYS.map((key) => [key, Number(draft[key])])));
    if (!next) {
      const wrong = LEDGER_KEYS.find((key) => {
        const value = Number(draft[key]);
        return !Number.isFinite(value) || value < TARGET_LIMITS[key][0] || value > TARGET_LIMITS[key][1];
      }) ?? 'calories';
      setError(`${LEDGER_LABELS[wrong]} must be between ${formatNumber(TARGET_LIMITS[wrong][0])} and ${formatNumber(TARGET_LIMITS[wrong][1])}.`);
      return;
    }
    onSave(next);
  };
  return (
    <form className="goal-form" onSubmit={submit}>
      {LEDGER_KEYS.map((key) => (
        <label key={key}>
          <span>{LEDGER_LABELS[key]} ({LEDGER_UNITS[key]})</span>
          <input type="number" inputMode="numeric" value={draft[key]} onChange={(event) => { setDraft((current) => ({ ...current, [key]: event.target.value })); setError(''); }} />
        </label>
      ))}
      {error && <p className="planner-error" role="alert">{error}</p>}
      <button className="primary-button primary-button--small" type="submit"><Check aria-hidden="true" /> Save goals</button>
    </form>
  );
}

function Ledger({ nutrition, targets, label }: { readonly nutrition: Nutrition; readonly targets: DailyTargets; readonly label: string }) {
  return (
    <div className="ledger" aria-label={label}>
      {ledgerRows(nutrition, targets).map((row) => {
        const width = Math.max(0, Math.min(100, row.target === 0 ? 0 : (row.actual / row.target) * 100));
        return (
          <div className={`ledger-row ledger-row--${ledgerTone(row.actual, row.target, row.key)}`} key={row.key}>
            <div className="ledger-row__label">
              <span>{LEDGER_LABELS[row.key]}</span>
              <span><strong>{formatNumber(row.actual)}</strong> of {formatNumber(row.target)} {LEDGER_UNITS[row.key]}</span>
            </div>
            <div className="ledger-bar" aria-hidden="true"><span style={{ width: `${width}%` }} /></div>
          </div>
        );
      })}
    </div>
  );
}
