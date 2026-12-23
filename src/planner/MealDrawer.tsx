import { X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { STARTER_RECIPES } from '../catalog';
import { containsBlockedDietTerm } from '../diet';
import { walmartUrlForIngredientName } from './ingredients';
import { PLANNER_RECIPES } from './recipes';
import type { MealSlotId } from './types';
import type { ResolvedMeal } from './week';

const DEFAULT_NOTE = 'Eating out.';

/** Planner recipe tags that suit each meal, so the picker lists them first. */
const FITS: Readonly<Record<MealSlotId, readonly string[]>> = {
  breakfast: ['breakfast'],
  lunch: ['lunch'],
  snack: ['snack'],
  extraSnack: ['extraSnack', 'snack'],
};

function searchableRecipeText(recipe: { readonly title: string; readonly cuisine: string; readonly tags: readonly string[]; readonly ingredients: readonly { readonly name: string }[] }): string {
  return `${recipe.title} ${recipe.cuisine} ${recipe.tags.join(' ')} ${recipe.ingredients.map((ingredient) => ingredient.name).join(' ')}`.toLowerCase();
}

function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits === 0 ? 0 : 0 }).format(value);
}

export function MealDrawer({
  slotLabel,
  slotId,
  meal,
  eatOutNote,
  mode,
  onClose,
  onSwap,
  onClear,
  onEatOut,
}: {
  readonly slotLabel: string;
  readonly slotId: MealSlotId;
  readonly meal?: ResolvedMeal;
  readonly eatOutNote?: string;
  readonly mode: 'meal' | 'swap' | 'eat-out';
  readonly onClose: () => void;
  readonly onSwap: (recipeId: string) => void;
  readonly onClear: () => void;
  readonly onEatOut: (note: string) => void;
}) {
  const titleId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const onCloseRef = useRef(onClose);
  const [query, setQuery] = useState('');
  const [note, setNote] = useState(eatOutNote && eatOutNote !== DEFAULT_NOTE ? eatOutNote : '');
  const [noteError, setNoteError] = useState('');
  const [panel, setPanel] = useState(mode);

  useEffect(() => { setPanel(mode); }, [mode]);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const appRoot = document.getElementById('root');
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const rootWasInert = appRoot?.inert ?? false;
    const previousAriaHidden = appRoot?.getAttribute('aria-hidden') ?? null;
    const focusable = () => dialog
      ? [...dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
      : [];
    const focusFirst = () => {
      const preferred = dialog?.querySelector<HTMLElement>('[data-dialog-initial-focus]');
      (preferred ?? dialog)?.focus({ preventScroll: true });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) { event.preventDefault(); dialog?.focus(); return; }
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && index <= 0) { event.preventDefault(); items.at(-1)?.focus(); }
      if (!event.shiftKey && (index < 0 || index === items.length - 1)) { event.preventDefault(); items[0].focus(); }
    };
    document.body.style.overflow = 'hidden';
    if (appRoot) { appRoot.inert = true; appRoot.setAttribute('aria-hidden', 'true'); }
    const frame = window.requestAnimationFrame(focusFirst);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown, true);
      if (appRoot) {
        appRoot.inert = rootWasInert;
        if (previousAriaHidden === null) appRoot.removeAttribute('aria-hidden');
        else appRoot.setAttribute('aria-hidden', previousAriaHidden);
      }
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (panel !== 'swap' && panel !== 'eat-out') return;
    dialogRef.current?.querySelector<HTMLElement>('[data-dialog-initial-focus]')?.focus({ preventScroll: true });
  }, [panel]);

  const normalized = query.trim().toLowerCase();
  const matches = useMemo(() => {
    const planner = PLANNER_RECIPES
      .filter((recipe) => !normalized || searchableRecipeText(recipe).includes(normalized))
      .map((recipe) => ({ recipe, fits: recipe.tags.some((tag) => FITS[slotId].includes(tag)) }))
      .sort((left, right) => Number(right.fits) - Number(left.fits))
      .map(({ recipe }) => ({ id: recipe.id, title: recipe.title, nutrition: recipe.nutritionPerServing }));
    const catalog = STARTER_RECIPES
      .filter((recipe) => normalized ? searchableRecipeText(recipe).includes(normalized) : slotId === 'lunch')
      .map((recipe) => ({ id: recipe.id, title: recipe.title, nutrition: recipe.nutritionPerServing }));
    return [...planner, ...catalog];
  }, [normalized, slotId]);
  const shown = matches.slice(0, 40);

  return createPortal(
    <div className="dialog-backdrop" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section className="buying-dialog planner-drawer" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="buying-dialog__header">
          <div>
            <span className="eyebrow">{slotLabel}</span>
            <h2 id={titleId}>{panel === 'swap' ? 'Pick a meal' : panel === 'eat-out' ? 'Eating out' : meal?.title ?? (eatOutNote ? 'Eating out' : 'Nothing planned')}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button>
        </header>
        <div className="buying-dialog__body">
          {panel === 'meal' && meal && <MealBody meal={meal} />}
          {panel === 'meal' && !meal && eatOutNote && (
            <p>{eatOutNote === DEFAULT_NOTE ? 'You’re eating out, so this meal isn’t counted in the day’s totals.' : eatOutNote}</p>
          )}
          {panel === 'meal' && !meal && !eatOutNote && <p className="planner-muted">Pick a meal, or mark it as eating out.</p>}
          {panel === 'swap' && (
            <div className="planner-swap">
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or ingredient" aria-label="Search recipes" data-dialog-initial-focus={panel === 'swap' ? '' : undefined} />
              <ul>
                {shown.map((recipe) => (
                  <li key={recipe.id}>
                    <button type="button" onClick={() => onSwap(recipe.id)}>
                      <span>{recipe.title}</span>
                      <small>{formatNumber(recipe.nutrition.calories)} kcal, {formatNumber(recipe.nutrition.proteinG)} g protein</small>
                    </button>
                  </li>
                ))}
              </ul>
              {shown.length === 0 && <p className="planner-muted">No recipes match “{query.trim()}”.</p>}
              {matches.length > shown.length && <p className="planner-muted">{matches.length - shown.length} more. Search to narrow it down.</p>}
            </div>
          )}
          {panel === 'eat-out' && (
            <form className="planner-eatout" onSubmit={(event) => {
                event.preventDefault();
                const nextNote = note.trim() || DEFAULT_NOTE;
                if (containsBlockedDietTerm(nextNote)) {
                  setNoteError('This plan is vegetarian only, so that note can’t be saved.');
                  noteRef.current?.focus();
                  return;
                }
                setNoteError('');
                onEatOut(nextNote);
              }}>
              <label>
                <span>Where, or what you’ll order (optional)</span>
                <textarea ref={noteRef} value={note} onChange={(event) => { setNote(event.target.value); setNoteError(''); }} rows={3} data-dialog-initial-focus={panel === 'eat-out' ? '' : undefined} aria-invalid={noteError ? true : undefined} aria-describedby={noteError ? errorId : undefined} />
              </label>
              {noteError && <p className="planner-error" id={errorId} role="alert">{noteError}</p>}
              <p className="planner-muted">Meals out aren’t counted, and that day is left out of your average.</p>
              <button className="primary-button" type="submit">Save</button>
            </form>
          )}
          <div className="planner-drawer__actions">
            {panel !== 'swap' && <button className="secondary-button" type="button" onClick={() => setPanel('swap')}>{meal ? 'Swap' : 'Pick a meal'}</button>}
            {panel !== 'eat-out' && <button className="secondary-button" type="button" onClick={() => setPanel('eat-out')}>Eating out</button>}
            {(meal || eatOutNote) && <button className="secondary-button" type="button" onClick={onClear}>Clear</button>}
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}

function MealBody({ meal }: { meal: ResolvedMeal }) {
  const nutrition = meal.nutrition;
  const sources = [...new Set(meal.ingredients.map((ingredient) => ingredient.sourceLabel))];
  const checks = meal.ingredients.filter((ingredient) => /gelatin/i.test(ingredient.sourceNote));
  return (
    <div className="planner-meal">
      <p>{meal.description}</p>
      <div className="planner-meal__macros" aria-label="Per serving">
        <span><b>{formatNumber(nutrition.calories)}</b> kcal</span>
        <span><b>{formatNumber(nutrition.proteinG)}</b> g protein</span>
        <span><b>{formatNumber(nutrition.carbsG)}</b> g carbs</span>
        <span><b>{formatNumber(nutrition.fatG)}</b> g fat</span>
        <span><b>{formatNumber(nutrition.fiberG)}</b> g fiber</span>
      </div>
      <h3>Ingredients{meal.servings > 1 ? ` for ${meal.servings} servings` : ''}</h3>
      <ul className="planner-ingredients">
        {meal.ingredients.map((ingredient) => {
          const buyHref = ingredient.walmartUrl ?? walmartUrlForIngredientName(ingredient.name);
          return (
            <li key={`${ingredient.name}-${ingredient.amountLabel}`}>
              <span>{withName(ingredient.amountLabel, ingredient.name)}</span>
              {buyHref && <a href={buyHref} target="_blank" rel="noreferrer">Buy</a>}
            </li>
          );
        })}
      </ul>
      {checks.length > 0 && <p className="planner-muted">Some yogurts contain gelatin. Check the label.</p>}
      <h3>Method</h3>
      <ol className="method-list">
        {meal.steps.map((step, index) => <li key={`${meal.id}-step-${index}`}><span>{index + 1}</span><p>{step}</p></li>)}
      </ol>
      <p className="planner-muted">Nutrition from: {sources.join(', ')}.</p>
    </div>
  );
}

/** Planner amounts already name the food; catalog amounts don't. */
function withName(amount: string, name: string): string {
  const words = name.toLowerCase().split(/[\s,]+/);
  return words.some((word) => word.length > 3 && amount.toLowerCase().includes(word)) ? amount : `${amount} ${name.toLowerCase()}`;
}
