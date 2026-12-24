import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  Check,
  ChefHat,
  ChevronRight,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  Leaf,
  LoaderCircle,
  MapPin,
  Search,
  Settings2,
  ShoppingBasket,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  type ChangeEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AISLES, aisleFor } from './aisles';
import { amountLabelFor, STARTER_PRODUCTS, STARTER_RECIPES } from './catalog';
import { amountHint } from './method';
import { plateCredit, plateForRecipe, plateSrc } from './plates';
import { SwipeDeck } from './SwipeDeck';
import { containsBlockedDietTerm } from './diet';
import {
  groceryGuideForProductId,
  retailerLinks,
  type GroceryGuide,
} from './grocery';
import type { Recipe, RecipesSettings, ShoppingItem } from './model';
import {
  filterAndSortRecipes,
  type RecipeSearchOptions,
  type RecipeSort,
} from './recipe-search';
import { BuyLink } from './planner/BuyLink';
import { walmartUrlForIngredientName } from './planner/ingredients';
import { PlannerView } from './planner/PlannerView';
import { activeWeekPlan, WEEK_PLAN_ID } from './planner/storage';
import { weekHeading } from './planner/week';
import { WeekGrocery } from './planner/WeekGrocery';
import { useRecipesStore } from './store';
import { useRecipesSync } from './useRecipesSync';

type ListView = 'week' | 'browse' | 'saved' | 'grocery' | 'settings';
type Route = { readonly view: ListView } | { readonly view: 'recipe'; readonly recipeId: string };

interface ViewDefinition {
  readonly id: ListView;
  readonly label: string;
  readonly title: string;
  readonly icon: LucideIcon;
}

const VIEWS: readonly ViewDefinition[] = [
  { id: 'browse', label: 'Recipes', title: 'Recipes', icon: ChefHat },
  { id: 'week', label: 'Week', title: 'Week plan', icon: CalendarDays },
  { id: 'saved', label: 'Saved', title: 'Saved recipes', icon: Bookmark },
  { id: 'grocery', label: 'Grocery', title: 'Grocery list', icon: ShoppingBasket },
  { id: 'settings', label: 'Settings', title: 'Settings', icon: Settings2 },
];

const PROTEIN_FILTERS = ['Paneer', 'Tofu', 'Beans', 'Lentils', 'Eggs', 'Tempeh', 'Seitan', 'Cheese', 'Edamame', 'Greek yogurt', 'Green peas'] as const;
const BACK_LABELS: Readonly<Record<ListView, string>> = {
  week: 'Back to the week',
  browse: 'Back to recipes',
  saved: 'Back to saved',
  grocery: 'Back to grocery',
  settings: 'Back to settings',
};
const CALORIE_BANDS = [
  { id: 'all', label: 'All meals' },
  { id: '800-899', label: '800–899 kcal' },
  { id: '900-1099', label: '900–1,099 kcal' },
  { id: '1100+', label: '1,100+ kcal' },
] as const;

function routeFromHash(): Route | undefined {
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return undefined;
  const [view = 'week', encodedId] = raw.split('/');
  if (view === 'recipe' && encodedId) {
    try {
      const recipeId = decodeURIComponent(encodedId);
      if (recipeId === WEEK_PLAN_ID) return { view: 'week' };
      return { view: 'recipe', recipeId };
    } catch {
      return { view: 'week' };
    }
  }
  return VIEWS.some((candidate) => candidate.id === view)
    ? { view: view as ListView }
    : { view: 'week' };
}

function useHashRoute(): [Route | undefined, (route: Route) => void] {
  const [route, setRoute] = useState<Route | undefined>(routeFromHash);
  useEffect(() => {
    const update = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const navigate = useCallback((next: Route) => {
    const hash = next.view === 'recipe'
      ? `/recipe/${encodeURIComponent(next.recipeId)}`
      : `/${next.view}`;
    if (window.location.hash !== `#${hash}`) window.location.hash = hash;
    setRoute(next);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, []);
  return [route, navigate];
}

function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(value);
}

function totalMinutes(recipe: Recipe): number {
  return recipe.prepMinutes + recipe.cookMinutes;
}

interface GroceryRow {
  readonly key: string;
  readonly name: string;
  readonly amountLabel?: string;
  readonly checked: boolean;
  readonly createdAt: string;
  readonly items: readonly ShoppingItem[];
}

function consolidateShoppingItems(items: readonly ShoppingItem[]): GroceryRow[] {
  const grouped = new Map<string, ShoppingItem[]>();
  for (const item of items) {
    const key = item.name.trim().toLocaleLowerCase();
    grouped.set(key, [...(grouped.get(key) ?? []), item]);
  }
  return [...grouped.entries()].map(([key, entries]) => {
    const remaining = entries.filter((item) => !item.checked);
    const displayedEntries = remaining.length > 0 ? remaining : entries;
    const labels = displayedEntries.map((item) => item.amountLabel ?? 'amount as needed');
    const sameAmount = new Set(labels).size === 1;
    const amountLabel = sameAmount && displayedEntries.length > 1
        ? `${displayedEntries.length} recipes, ${labels[0]} each`
        : labels.join(' + ');
    return {
      key,
      name: entries[0].name,
      ...(amountLabel ? { amountLabel } : {}),
      checked: remaining.length === 0,
      createdAt: entries.reduce((earliest, item) => item.createdAt < earliest ? item.createdAt : earliest, entries[0].createdAt),
      items: entries,
    };
  });
}

function MacroStrip({ recipe, compact = false }: { recipe: Recipe; compact?: boolean }) {
  const nutrition = recipe.nutritionPerServing;
  return (
    <div className={`macro-strip${compact ? ' macro-strip--compact' : ''}`} aria-label="Nutrition per serving">
      <div className="macro-stat macro-stat--calories"><span>Calories</span><strong>{formatNumber(nutrition.calories)}</strong><small>kcal</small></div>
      <div className="macro-stat macro-stat--protein"><span>Protein</span><strong>{formatNumber(nutrition.proteinG, 1)}</strong><small>g</small></div>
      <div className="macro-stat macro-stat--carbs"><span>Carbs</span><strong>{formatNumber(nutrition.carbsG, 1)}</strong><small>g</small></div>
      <div className="macro-stat macro-stat--fat"><span>Fat</span><strong>{formatNumber(nutrition.fatG, 1)}</strong><small>g</small></div>
    </div>
  );
}

function SaveButton({ saved, onClick, label = true }: { saved: boolean; onClick: () => void; label?: boolean }) {
  return (
    <button className={`save-button${saved ? ' is-saved' : ''}`} type="button" onClick={(event) => { event.stopPropagation(); onClick(); }} aria-pressed={saved} aria-label={saved ? 'Remove from saved recipes' : 'Save recipe'}>
      {saved ? <BookmarkCheck aria-hidden="true" /> : <Bookmark aria-hidden="true" />}
      {label && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}

function RecipeCard({ recipe, saved, onOpen, onToggleSave }: { recipe: Recipe; saved: boolean; onOpen: () => void; onToggleSave: () => void }) {
  const photo = plateForRecipe(recipe);
  return (
    <article className="meal-card">
      <div className="meal-card__art">
        <img src={plateSrc(photo)} alt="" draggable={false} loading="lazy" />
        <a className="meal-card__credit" href={photo.source} target="_blank" rel="noreferrer" tabIndex={-1} title={`${photo.artist}, ${photo.license}`} onClick={(event) => event.stopPropagation()}>{plateCredit(photo)}</a>
      </div>
      <div className="meal-card__body">
        <h3>{recipe.title}</h3>
        <p className="meal-card__facts">{recipe.cuisine}, {totalMinutes(recipe)} min, {recipe.ingredients.length} ingredients</p>
        <p className="meal-card__macros"><b>{formatNumber(recipe.nutritionPerServing.calories)}</b> kcal, <b>{formatNumber(recipe.nutritionPerServing.proteinG)} g</b> protein</p>
      </div>
      <button className="meal-card__open" type="button" onClick={onOpen} aria-label={`Open ${recipe.title}: ${formatNumber(recipe.nutritionPerServing.calories)} calories, ${formatNumber(recipe.nutritionPerServing.proteinG)} grams protein, ${totalMinutes(recipe)} minutes`} />
      <SaveButton saved={saved} onClick={onToggleSave} label={false} />
    </article>
  );
}

function Dialog({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const appRoot = document.getElementById('root');
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const rootWasInert = appRoot?.inert ?? false;
    const previousAriaHidden = appRoot?.getAttribute('aria-hidden') ?? null;
    const focusable = () => dialog ? [...dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')] : [];
    const focusFirst = () => (dialog?.querySelector<HTMLElement>('[data-dialog-initial-focus]') ?? dialog)?.focus({ preventScroll: true });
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

  return createPortal(
    <div className="dialog-backdrop" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section className="buying-dialog" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="buying-dialog__header"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2 id={titleId}>{title}</h2></div><button className="icon-button" type="button" onClick={onClose} aria-label="Close"><X aria-hidden="true" /></button></header>
        <div className="buying-dialog__body">{children}</div>
      </section>
    </div>, document.body,
  );
}

function BuyingGuide({ guide, amountLabel, onClose }: { guide: GroceryGuide; amountLabel?: string; onClose: () => void }) {
  const budgetLinks = retailerLinks(guide.budget.searchQuery);
  const bestLinks = retailerLinks(guide.bestForDish.searchQuery);
  // Plain vegetables, rice and beans have nothing to check.
  const labelCheck = /^(?:Fresh|Plain|Pure|Peanut|Coconut|Eggs)\b/.test(guide.dietaryCheck ?? '') ? undefined : guide.dietaryCheck;
  return (
    <Dialog title={guide.name} onClose={onClose}>
      <div className="guide-intro"><div><p>{guide.explanation}</p>{amountLabel && <strong>You need {amountLabel}</strong>}</div></div>
      <dl className="guide-facts"><div><dt><MapPin aria-hidden="true" /> Where it is</dt><dd>{guide.typicalSection}</dd></div><div><dt><ShoppingBasket aria-hidden="true" /> How much to buy</dt><dd>{guide.packageGuidance}</dd></div></dl>
      <section className="pick-card pick-card--budget"><div><h3>Cheapest: {guide.budget.label}</h3><p>{guide.budget.reason}</p></div></section>
      <section className="pick-card pick-card--best"><div><h3>Best for cooking: {guide.bestForDish.label}</h3><p>{guide.bestForDish.reason}</p></div></section>
      <div className="guide-stores"><h3>Search stores</h3><div className="retailer-row"><a href={budgetLinks.heb} target="_blank" rel="noreferrer">H‑E‑B <ExternalLink aria-hidden="true" /></a><a href={budgetLinks.walmart} target="_blank" rel="noreferrer">Walmart <ExternalLink aria-hidden="true" /></a><a href={bestLinks.instacart} target="_blank" rel="noreferrer">Instacart <ExternalLink aria-hidden="true" /></a></div></div>
      <div className="guide-note"><strong>Storing it</strong><p>{guide.storage}</p></div>
      {labelCheck && <div className="notice notice--warning"><CircleAlert aria-hidden="true" /><div><strong>Vegetarian check</strong><span>{labelCheck}</span></div></div>}
    </Dialog>
  );
}

function SignOutStatus() {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const root = document.getElementById('root');
    const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (root) { root.inert = true; root.setAttribute('aria-hidden', 'true'); }
    panelRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = overflow; if (root) { root.inert = false; root.removeAttribute('aria-hidden'); } if (prior?.isConnected) prior.focus({ preventScroll: true }); };
  }, []);
  return createPortal(<div className="signout-scrim" role="alertdialog" aria-modal="true" aria-live="assertive" aria-labelledby={titleId} aria-describedby={descriptionId}><div ref={panelRef} tabIndex={-1}><LoaderCircle className="spin" aria-hidden="true" /><strong id={titleId}>Finishing sync…</strong><span id={descriptionId}>Keep this page open for a moment.</span></div></div>, document.body);
}

const SERVING_CHOICES = [1, 2, 3, 4, 6] as const;

interface ScaledIngredient {
  readonly key: string;
  readonly name: string;
  readonly amount: string;
  readonly hint?: string;
  readonly guide?: GroceryGuide;
}

function scaledIngredients(recipe: Recipe, servings: number): ScaledIngredient[] {
  return recipe.ingredients.map((ingredient, index) => {
    const guide = ingredient.productId ? groceryGuideForProductId(ingredient.productId) : undefined;
    const grams = Math.round((ingredient.snapshot?.serving.grams ?? 0) * (ingredient.snapshot?.servings ?? 0) * servings);
    const known = ingredient.productId?.startsWith('starter:') && grams > 0;
    const id = ingredient.productId?.replace('starter:', '') ?? '';
    const amount = known ? amountLabelFor(id, grams) : servings > 1 ? `${servings} × ${ingredient.amountLabel}` : ingredient.amountLabel;
    const hint = known ? amountHint(id, grams) : undefined;
    return {
      key: `${ingredient.id}-${index}`,
      name: ingredient.name,
      amount: ingredient.optional ? `${amount}, optional` : amount,
      ...(hint ? { hint } : {}),
      ...(guide ? { guide } : {}),
    };
  });
}

function RecipeDetail({ recipe, saved, backLabel, onBack, onToggleSave, onAddToList, onOpenGuide }: { recipe: Recipe; saved: boolean; backLabel: string; onBack: () => void; onToggleSave: () => void; onAddToList: (items: readonly ScaledIngredient[]) => void; onOpenGuide: (guide: GroceryGuide, amount: string) => void }) {
  const nutrition = recipe.nutritionPerServing;
  const photo = plateForRecipe(recipe);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [servings, setServings] = useState(1);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const ingredients = useMemo(() => scaledIngredients(recipe, servings), [recipe, servings]);
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); setServings(1); setDone(new Set()); }, [recipe.id]);
  const tick = (key: string) => setDone((current) => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next; });
  return (
    <div className="recipe-page">
      <button className="back-button" type="button" onClick={onBack}><ArrowLeft aria-hidden="true" /> {backLabel}</button>
      <section className="recipe-hero">
        <figure className="recipe-hero__photo">
          <img src={plateSrc(photo)} alt={photo.alt} />
          <figcaption>A similar dish. <a href={photo.source} target="_blank" rel="noreferrer" title={`${photo.artist}, ${photo.license}`}>{plateCredit(photo)}</a></figcaption>
        </figure>
        <div className="recipe-hero__copy">
          <h1 ref={titleRef} tabIndex={-1}>{recipe.title}</h1>
          <p>{recipe.description}</p>
          <p className="recipe-hero__meta"><span>{recipe.cuisine}</span><span><Clock3 aria-hidden="true" /> {totalMinutes(recipe)} min ({recipe.prepMinutes} prep, {recipe.cookMinutes} cooking)</span></p>
          <MacroStrip recipe={recipe} />
          <p className="recipe-hero__more">Per serving, with {formatNumber(nutrition.fiberG)} g fiber, {formatNumber(nutrition.saturatedFatG)} g saturated fat, and {formatNumber(nutrition.sodiumMg)} mg sodium.</p>
          <div className="recipe-hero__actions"><button className="primary-button" type="button" onClick={() => onAddToList(ingredients)}><ShoppingBasket aria-hidden="true" /> Add to grocery list</button><SaveButton saved={saved} onClick={onToggleSave} /></div>
        </div>
      </section>
      <div className="recipe-content-grid">
        <section className="recipe-section ingredients-section">
          <div className="section-heading"><h2>Ingredients</h2>
            <label className="servings"><span>Servings</span><select value={servings} onChange={(event) => setServings(Number(event.target.value))}>{SERVING_CHOICES.map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
          </div>
          <ul className="ingredient-stack">{ingredients.map((ingredient) => (
            <li className={`ingredient-row${done.has(ingredient.key) ? ' is-done' : ''}`} key={ingredient.key}>
              <label><input type="checkbox" checked={done.has(ingredient.key)} onChange={() => tick(ingredient.key)} /><span><strong>{ingredient.amount}</strong> {ingredient.name}{ingredient.hint && <small>{ingredient.hint}</small>}</span></label>
              {ingredient.guide && <button type="button" onClick={() => onOpenGuide(ingredient.guide!, ingredient.amount)} aria-label={`Buying tips for ${ingredient.name}`}>Buying tips</button>}
            </li>
          ))}</ul>
        </section>
        <section className="recipe-section method-section">
          <div className="section-heading"><h2>Method</h2></div>
          <ol className="method-list">{recipe.steps.map((step, index) => <li key={`${recipe.id}-step-${index}`}><span>{index + 1}</span><p>{step}</p></li>)}</ol>
          <p className="nutrition-note">Nutrition is added up from standard values for each ingredient. Packaged foods vary, so go by the label if you track closely.</p>
        </section>
      </div>
      <div className="recipe-mobile-actions"><button className="primary-button" type="button" onClick={() => onAddToList(ingredients)}><ShoppingBasket aria-hidden="true" /> Add to grocery list</button><SaveButton saved={saved} onClick={onToggleSave} label={false} /></div>
    </div>
  );
}

/** Saved copies of catalog recipes show the catalog's latest text and amounts. */
function currentRecipe(saved: Recipe | undefined): Recipe | undefined {
  if (!saved || saved.origin !== 'starter') return saved;
  return STARTER_RECIPES.find((recipe) => recipe.id === saved.id) ?? saved;
}

const BROWSE_MODE_KEY = 'recipes:browse-mode';
function rememberedBrowseMode(): 'swipe' | 'list' {
  try { return window.localStorage.getItem(BROWSE_MODE_KEY) === 'list' ? 'list' : 'swipe'; } catch { return 'swipe'; }
}

function App() {
  const [chosenRoute, navigate] = useHashRoute();
  const store = useRecipesStore();
  const sync = useRecipesSync(store);
  const state = store.state;
  const hasPlan = Boolean(state?.recipes.some((recipe) => recipe.id === WEEK_PLAN_ID));
  const home: ListView = hasPlan ? 'week' : 'browse';
  const route = useMemo<Route>(() => chosenRoute ?? { view: home }, [chosenRoute, home]);
  const [query, setQuery] = useState('');
  const [cuisine, setCuisine] = useState('All');
  const [protein, setProtein] = useState('All');
  const [maxMinutes, setMaxMinutes] = useState<number | undefined>();
  const [calorieBand, setCalorieBand] = useState<'all' | '800-899' | '900-1099' | '1100+'>('all');
  const [minProteinG, setMinProteinG] = useState<number | undefined>();
  const [sort, setSort] = useState<RecipeSort>('recommended');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [browseMode, setBrowseMode] = useState<'swipe' | 'list'>(rememberedBrowseMode);
  const [listLimit, setListLimit] = useState(24);
  const chooseMode = (mode: 'swipe' | 'list') => { setBrowseMode(mode); try { window.localStorage.setItem(BROWSE_MODE_KEY, mode); } catch { /* private browsing */ } };
  const [deckIndex, setDeckIndex] = useState(0);
  const [freshLikes, setFreshLikes] = useState<readonly string[]>([]);
  const [activeGuide, setActiveGuide] = useState<{ guide: GroceryGuide; amount?: string }>();
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'error' }>();
  const [shoppingDraft, setShoppingDraft] = useState('');
  const returnViewRef = useRef<ListView>('browse');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnedFromRecipe = useRef(false);
  const filterDrawerId = useId();

  const showToast = useCallback((message: string, tone: 'ok' | 'error' = 'ok') => { setToast({ message, tone }); window.setTimeout(() => setToast((current) => current?.message === message ? undefined : current), 3000); }, []);
  const theme = state?.settings.theme;
  useEffect(() => {
    if (!theme) return undefined;
    document.documentElement.dataset.theme = theme;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme !== 'light' && media.matches);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131512' : '#f7f7f5');
      document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', dark ? 'dark' : 'light');
    };
    apply();
    if (theme !== 'system') return undefined;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    if (route.view === 'recipe') {
      returnedFromRecipe.current = true;
      return;
    }
    if (!returnedFromRecipe.current) return;
    returnedFromRecipe.current = false;
    headingRef.current?.focus();
  }, [route]);
  useEffect(() => {
    const match = window.location.hash.match(/^#\/recipe\/([^/?#]+)/);
    if (!match) return;
    try {
      if (decodeURIComponent(match[1]) === WEEK_PLAN_ID) navigate({ view: 'week' });
    } catch {
      navigate({ view: 'week' });
    }
  }, [navigate]);

  const filterCount = [cuisine !== 'All', protein !== 'All', maxMinutes !== undefined, calorieBand !== 'all', minProteinG !== undefined].filter(Boolean).length;
  const clearFilters = () => { setCuisine('All'); setProtein('All'); setMaxMinutes(undefined); setCalorieBand('all'); setMinProteinG(undefined); };
  const cuisines = useMemo(() => [...new Set(STARTER_RECIPES.map((recipe) => recipe.cuisine))].sort(), []);
  const savedRecipes = useMemo(() => (state?.recipes ?? []).filter((recipe) => recipe.id !== WEEK_PLAN_ID).map((recipe) => currentRecipe(recipe) ?? recipe), [state?.recipes]);
  const savedIds = useMemo(() => new Set(savedRecipes.map((recipe) => recipe.id)), [savedRecipes]);
  const shoppingRows = useMemo(() => consolidateShoppingItems(state?.shopping ?? []), [state?.shopping]);
  const searchOptions = useMemo<RecipeSearchOptions>(() => ({ query, cuisines: cuisine === 'All' ? [] : [cuisine], proteins: protein === 'All' ? [] : [protein], ...(maxMinutes ? { maxMinutes } : {}), ...(calorieBand === 'all' ? {} : { calorieBand }), ...(minProteinG ? { minProteinG } : {}), sort }), [calorieBand, cuisine, maxMinutes, minProteinG, protein, query, sort]);
  const visibleRecipes = useMemo(() => filterAndSortRecipes(STARTER_RECIPES, searchOptions), [searchOptions]);
  const deckKey = visibleRecipes.map((recipe) => recipe.id).join('|');
  useEffect(() => { setDeckIndex(0); setFreshLikes([]); setListLimit(24); }, [deckKey]);
  const activeRecipe = route.view === 'recipe'
    ? currentRecipe(savedRecipes.find((recipe) => recipe.id === route.recipeId)) ?? STARTER_RECIPES.find((recipe) => recipe.id === route.recipeId)
    : undefined;
  const weekPlan = useMemo(() => activeWeekPlan(state), [state]);
  useEffect(() => {
    const page = route.view === 'recipe'
      ? (activeRecipe?.title ?? 'Recipe')
      : (VIEWS.find((view) => view.id === route.view)?.title ?? 'Recipes');
    document.title = `${page} - Recipes`;
  }, [activeRecipe?.title, route]);

  const openRecipe = (recipe: Recipe, from: ListView) => { returnViewRef.current = from; navigate({ view: 'recipe', recipeId: recipe.id }); };
  const toggleSave = (recipe: Recipe) => { if (savedIds.has(recipe.id)) { store.deleteRecipe(recipe.id); showToast('Removed from Saved.'); } else { store.saveRecipe(recipe); showToast('Saved for later.'); } };
  const addRecipeToList = (recipe: Recipe, items: readonly ScaledIngredient[]) => { const added = store.addShoppingItems(items.map((item) => ({ name: item.name, amountLabel: item.hint ?? item.amount, recipeId: recipe.id }))); showToast(added.length ? `${added.length} ingredients added to your grocery list.` : 'That recipe is already on your grocery list.'); };
  const copyGroceryList = async () => {
    const text = shoppingRows.filter((item) => !item.checked).map((item) => `${item.name}${item.amountLabel ? `: ${item.amountLabel}` : ''}`).join('\n');
    if (!text) return showToast('Your grocery list is empty.', 'error');
    try { await navigator.clipboard.writeText(text); showToast('Grocery list copied.'); } catch { showToast('This browser could not copy the list.', 'error'); }
  };
  const exportData = () => { try { const blob = new Blob([store.exportState()], { type: 'application/json' }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `recipes-backup-${new Date().toISOString().slice(0, 10)}.json`; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1500); } catch (error) { showToast(error instanceof Error ? error.message : 'Could not export Recipes.', 'error'); } };
  const importData = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (!window.confirm('Replace what’s in this browser with this backup?')) return;
      store.importState(text);
      showToast('Backup restored.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'That file isn’t a Recipes backup.', 'error');
    }
  };
  const resetLocalData = async () => { if (sync.user && sync.status !== 'synced') return showToast('Wait for sync to finish, or download a backup, before clearing.', 'error'); if (!window.confirm('Clear your saved recipes, week plan, and grocery list from this browser? This can’t be undone.')) return; try { await store.clearLocalData(); if (sync.user) window.location.reload(); else showToast('Cleared.'); } catch (error) { showToast(error instanceof Error ? error.message : 'Could not clear local data safely.', 'error'); } };

  if (!store.hydrated || !state) return <main className="loading-screen"><img className="brand-mark" src={`${import.meta.env.BASE_URL}favicon.png`} alt="" width="42" height="42" /><LoaderCircle className="spin" aria-hidden="true" /><p>Opening recipes…</p></main>;

  const listView: ListView = route.view === 'recipe' ? returnViewRef.current : route.view;
  const currentView = VIEWS.find((view) => view.id === listView) ?? VIEWS[0];
  const openShoppingCount = shoppingRows.filter((item) => !item.checked).length;
  const syncLabel = sync.status === 'synced' ? 'Synced' : sync.status === 'syncing' ? 'Syncing' : sync.status === 'offline' ? 'Offline' : sync.status === 'action-needed' ? 'Action needed' : 'On this device';
  const groupedShopping = AISLES.map((aisle) => ({
    aisle,
    items: shoppingRows.filter((item) => {
      const product = STARTER_PRODUCTS.find((candidate) => candidate.name.toLocaleLowerCase() === item.name.toLocaleLowerCase());
      return aisleFor(item.name, product && groceryGuideForProductId(product.id)?.typicalSection) === aisle;
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="app-shell">
      <button className="skip-link" type="button" onClick={() => document.getElementById('recipes-main')?.focus()}>Skip to content</button>
      <aside className="sidebar">
        <button className="brand" type="button" onClick={() => navigate({ view: home })} aria-label="Recipes home"><img className="brand-mark" src={`${import.meta.env.BASE_URL}favicon.png`} alt="" width="42" height="42" /><span><strong>Recipes</strong></span></button>
        <nav className="nav" aria-label="Primary navigation">{VIEWS.map((item) => { const Icon = item.icon; const active = listView === item.id && route.view !== 'recipe'; return <button key={item.id} className={`nav__item${active ? ' is-active' : ''}`} type="button" onClick={() => navigate({ view: item.id })} aria-current={active ? 'page' : undefined}><Icon aria-hidden="true" /><span>{item.label}</span>{item.id === 'saved' && savedRecipes.length > 0 && <b>{savedRecipes.length}</b>}{item.id === 'grocery' && openShoppingCount > 0 && <b>{openShoppingCount}</b>}</button>; })}</nav>
        <div className="diet-lock"><span><Leaf aria-hidden="true" /></span><div><strong>Vegetarian only</strong><small>Eggs and dairy, no meat or fish</small></div></div>
        <div className="sidebar__footer">{sync.user && <button className="sync-card" type="button" onClick={() => navigate({ view: 'settings' })}><span className={`sync-dot sync-dot--${sync.status}`} /><span><strong>{syncLabel}</strong></span><ChevronRight aria-hidden="true" /></button>}<a className="sidebar-docs-link" href={`${import.meta.env.BASE_URL}documentation/`}>Help</a></div>
      </aside>

      <main className="main" id="recipes-main" tabIndex={-1}>
        {route.view !== 'recipe' && <header className="topbar"><div>{listView === 'week' && <span className="eyebrow">{weekHeading(weekPlan)}</span>}<h1 ref={headingRef} tabIndex={-1}>{currentView.title}</h1></div></header>}
        <div className={route.view === 'recipe' ? 'main__content main__content--recipe' : 'main__content'}>
          {route.view === 'recipe' && activeRecipe && <RecipeDetail recipe={activeRecipe} saved={savedIds.has(activeRecipe.id)} backLabel={BACK_LABELS[returnViewRef.current]} onBack={() => navigate({ view: returnViewRef.current })} onToggleSave={() => toggleSave(activeRecipe)} onAddToList={(items) => addRecipeToList(activeRecipe, items)} onOpenGuide={(guide, amount) => setActiveGuide({ guide, amount })} />}
          {route.view === 'recipe' && !activeRecipe && <div className="empty-state"><ChefHat aria-hidden="true" /><h2>We can’t find that recipe</h2><p>The link may be old.</p><button className="primary-button" type="button" onClick={() => navigate({ view: 'browse' })}>Browse recipes</button></div>}

          {route.view === 'week' && <PlannerView plan={weekPlan} onPlanChange={store.setWeekPlan} onOpenGrocery={() => navigate({ view: 'grocery' })} />}

          {route.view === 'browse' && <div className="page-stack">
            <section className="browse-tools">
              <label className="hero-search"><span className="sr-only">Search recipes</span><Search aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by dish or ingredient" autoComplete="off" /></label>
              <div className="browse-tools__row">
                <div className="mode-switch" role="group" aria-label="How to browse"><button type="button" className={browseMode === 'swipe' ? 'is-active' : ''} aria-pressed={browseMode === 'swipe'} onClick={() => chooseMode('swipe')}>Swipe</button><button type="button" className={browseMode === 'list' ? 'is-active' : ''} aria-pressed={browseMode === 'list'} onClick={() => chooseMode('list')}>List</button></div>
                <label className="sort-select"><span className="sr-only">Sort recipes</span><select value={sort} onChange={(event) => setSort(event.target.value as RecipeSort)}><option value="recommended">Suggested</option><option value="fastest">Fastest</option><option value="protein">Most protein</option><option value="calories">Most calories</option></select></label>
                <button className={`filter-toggle${filtersOpen || filterCount > 0 ? ' is-active' : ''}`} type="button" onClick={() => setFiltersOpen((value) => !value)} aria-expanded={filtersOpen} aria-controls={filterDrawerId}><SlidersHorizontal aria-hidden="true" /> Filters{filterCount > 0 ? ` (${filterCount})` : ''}</button>
              </div>
              {filtersOpen && <div className="filter-drawer" id={filterDrawerId}>
                <label><span>Time</span><select value={maxMinutes ?? ''} onChange={(event) => setMaxMinutes(event.target.value ? Number(event.target.value) : undefined)}><option value="">Any</option><option value="30">30 min or less</option><option value="45">45 min or less</option></select></label>
                <label><span>Cuisine</span><select value={cuisine} onChange={(event) => setCuisine(event.target.value)}><option>All</option>{cuisines.map((value) => <option key={value}>{value}</option>)}</select></label>
                <label><span>Main protein</span><select value={protein} onChange={(event) => setProtein(event.target.value)}><option>All</option>{PROTEIN_FILTERS.map((value) => <option key={value}>{value}</option>)}</select></label>
                <label><span>Protein per serving</span><select value={minProteinG ?? ''} onChange={(event) => setMinProteinG(event.target.value ? Number(event.target.value) : undefined)}><option value="">Any</option><option value="40">40 g or more</option><option value="50">50 g or more</option></select></label>
                <label><span>Calories</span><select value={calorieBand} onChange={(event) => setCalorieBand(event.target.value as typeof calorieBand)}>{CALORIE_BANDS.map((band) => <option value={band.id} key={band.id}>{band.label}</option>)}</select></label>
                {filterCount > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}
              </div>}
              <p className="browse-tools__count">{visibleRecipes.length === STARTER_RECIPES.length ? `${visibleRecipes.length} vegetarian recipes, with eggs and dairy` : `${visibleRecipes.length} of ${STARTER_RECIPES.length} recipes`}</p>
            </section>
            {visibleRecipes.length === 0 ? <div className="empty-state"><Search aria-hidden="true" /><h2>No recipes match</h2><p>Try a shorter search or fewer filters.</p><button className="secondary-button" type="button" onClick={() => { setQuery(''); clearFilters(); }}>Clear search and filters</button></div> : browseMode === 'swipe' ? <SwipeDeck recipes={visibleRecipes} index={deckIndex} savedIds={savedIds} onOpen={(recipe) => openRecipe(recipe, 'browse')} onChoose={(recipe) => { if (!savedIds.has(recipe.id)) { store.saveRecipe(recipe); setFreshLikes((ids) => [...ids, recipe.id]); } setDeckIndex((current) => current + 1); }} onPass={() => setDeckIndex((current) => current + 1)} onUndo={() => { const previous = visibleRecipes[deckIndex - 1]; if (previous && freshLikes.includes(previous.id)) { store.deleteRecipe(previous.id); setFreshLikes((ids) => ids.filter((id) => id !== previous.id)); } setDeckIndex((current) => Math.max(0, current - 1)); }} onRestart={() => { setDeckIndex(0); setFreshLikes([]); }} /> : <><section className="meal-grid" aria-label="Recipe results">{visibleRecipes.slice(0, listLimit).map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} saved={savedIds.has(recipe.id)} onOpen={() => openRecipe(recipe, 'browse')} onToggleSave={() => toggleSave(recipe)} />)}</section>{visibleRecipes.length > listLimit && <button className="secondary-button show-more" type="button" onClick={() => setListLimit((limit) => limit + 24)}>Show more ({visibleRecipes.length - listLimit} left)</button>}</>}
          </div>}

          {route.view === 'saved' && <div className="page-stack">{savedRecipes.length ? <section className="meal-grid" aria-label="Saved recipes">{savedRecipes.map((recipe) => <RecipeCard key={recipe.id} recipe={recipe} saved onOpen={() => openRecipe(recipe, 'saved')} onToggleSave={() => toggleSave(recipe)} />)}</section> : <div className="empty-state"><Bookmark aria-hidden="true" /><h2>Nothing saved yet</h2><p>Save a recipe and it shows up here.</p><button className="primary-button" type="button" onClick={() => navigate({ view: 'browse' })}>Find a recipe</button></div>}</div>}

          {route.view === 'grocery' && <div className="page-stack page-stack--narrow"><form className="quick-add" onSubmit={(event) => { event.preventDefault(); if (containsBlockedDietTerm(shoppingDraft)) return showToast('This list is vegetarian only.', 'error'); const added = store.addShoppingItem(shoppingDraft); if (added) { setShoppingDraft(''); showToast(`${added.name} added.`); } }}><input value={shoppingDraft} onChange={(event) => setShoppingDraft(event.target.value)} placeholder="Add an item" aria-label="Add grocery item" /><button className="primary-button primary-button--small" type="submit">Add</button></form>
            <WeekGrocery plan={weekPlan} onAdd={(lines) => { const added = store.addShoppingItems(lines.map((line) => ({ name: line.name, amountLabel: line.amountLabel }))); showToast(added.length ? `${added.length} items added to your list.` : 'Those are already on your list.'); }} />
            {shoppingRows.length > 0 ? <div className="grocery-groups">{groupedShopping.map(({ aisle, items }) => <section className="grocery-group" key={aisle}><header><h3>{aisle}</h3></header><div>{[...items].sort((a, b) => Number(a.checked) - Number(b.checked) || a.createdAt.localeCompare(b.createdAt)).map((item) => { const product = STARTER_PRODUCTS.find((candidate) => candidate.name.toLocaleLowerCase() === item.name.toLocaleLowerCase()); const guide = product ? groceryGuideForProductId(product.id) : undefined; return <article className={`grocery-row${item.checked ? ' is-checked' : ''}`} key={item.key}><button className="check-button" type="button" onClick={() => { const shouldCheck = !item.checked; item.items.filter((entry) => entry.checked !== shouldCheck).forEach((entry) => store.toggleShoppingItem(entry.id)); }} aria-label={`${item.checked ? 'Uncheck' : 'Check'} ${item.name}`}>{item.checked && <Check aria-hidden="true" />}</button><div className="grocery-row__name"><h4>{item.name}</h4>{item.amountLabel && <p>{item.amountLabel}</p>}</div><div className="grocery-row__actions">{guide && <button className="guide-button" type="button" onClick={() => setActiveGuide({ guide, amount: item.amountLabel })}>Buying tips</button>}{!guide && <BuyLink href={walmartUrlForIngredientName(item.name)} />}</div><button className="icon-button" type="button" onClick={() => item.items.forEach((entry) => store.deleteShoppingItem(entry.id))} aria-label={`Delete ${item.name}`}><X aria-hidden="true" /></button></article>; })}</div></section>)}</div> : <div className="empty-state"><ShoppingBasket aria-hidden="true" /><h2>Your list is empty</h2><p>Add this week’s meals above, or open a recipe and tap “Add to grocery list”.</p><button className="primary-button" type="button" onClick={() => navigate({ view: 'browse' })}>Find a recipe</button></div>}
            {shoppingRows.length > 0 && <div className="grocery-actions"><button className="secondary-button" type="button" onClick={() => void copyGroceryList()}><Copy aria-hidden="true" /> Copy list</button></div>}{state.shopping.some((item) => item.checked) && <button className="clear-checked" type="button" onClick={store.clearCheckedShopping}><Trash2 aria-hidden="true" /> Clear checked items</button>}</div>}

          {route.view === 'settings' && <div className="page-stack page-stack--narrow"><section className="settings-card"><div className="section-heading"><div><h2>Theme</h2></div></div><div className="theme-picker">{(['system', 'light', 'dark'] as RecipesSettings['theme'][]).map((theme) => <button key={theme} type="button" className={state.settings.theme === theme ? 'is-active' : ''} onClick={() => store.updateSettings({ theme })} aria-pressed={state.settings.theme === theme}><span>{theme === 'system' ? <Settings2 aria-hidden="true" /> : theme === 'light' ? <Sparkles aria-hidden="true" /> : <Leaf aria-hidden="true" />}</span><div><strong>{theme === 'system' ? 'Match my device' : theme[0].toUpperCase() + theme.slice(1)}</strong></div>{state.settings.theme === theme && <Check aria-hidden="true" />}</button>)}</div></section>
            <section className="settings-card">
              <div className="section-heading"><div><h2>Your data</h2><p>{sync.user ? 'Your saved recipes, week plan, and grocery list sync to your account.' : 'Your saved recipes, week plan, and grocery list are kept in this browser. To use them on another device, download a backup here and restore it there.'}</p></div></div>
              <div className="settings-actions"><button className="secondary-button" type="button" onClick={exportData}><Download aria-hidden="true" /> Download backup</button><label className="secondary-button"><Upload aria-hidden="true" /> Restore backup<input className="sr-only" type="file" accept="application/json,.json" onChange={importData} /></label><button className="secondary-button secondary-button--danger" type="button" onClick={() => void resetLocalData()}><Trash2 aria-hidden="true" /> Clear this browser</button></div>
              {store.storageWarning && <div className="notice notice--warning"><CircleAlert aria-hidden="true" /><div><strong>Saving may not work here</strong><span>{store.storageWarning}</span></div></div>}
            </section>
            <section className="settings-card">
              <div className="section-heading"><div><h2>About these recipes</h2><p>Every recipe is one full meal of 800 calories or more, vegetarian with eggs and dairy. Calories and macros are added up from USDA and typical values for each ingredient. They’re estimates, not medical advice, so check labels for allergens and exact numbers.</p></div></div>
              <a className="text-link" href={`${import.meta.env.BASE_URL}documentation/`}>Help and data sources</a>
            </section>
            <section className="settings-owner">
              {sync.user
                ? <><p>Signed in as {sync.user.displayName ?? sync.user.email}. {syncLabel}.</p><button className="guide-button" type="button" onClick={() => void sync.signOut().catch((error) => showToast(error instanceof Error ? error.message : 'Could not sign out.', 'error'))} disabled={sync.signingOut}>{sync.signingOut ? 'Finishing sync…' : 'Sign out'}</button></>
                : <><p>Sync between devices is only set up for the site owner.</p><button className="guide-button" type="button" onClick={() => void sync.signIn().catch((error) => showToast(error instanceof Error ? error.message : 'Could not sign in.', 'error'))}>Owner sign-in</button></>}
              {sync.message && <p role="status">{sync.message}</p>}
            </section></div>}
        </div>
      </main>

      {route.view !== 'recipe' && <nav className="bottom-nav" aria-label="Mobile navigation">{VIEWS.map((item) => { const Icon = item.icon; const active = route.view === item.id; return <button key={item.id} className={active ? 'is-active' : ''} type="button" onClick={() => navigate({ view: item.id })} aria-current={active ? 'page' : undefined}><Icon aria-hidden="true" /><span>{item.label}</span>{item.id === 'saved' && savedRecipes.length > 0 && <b>{savedRecipes.length}</b>}{item.id === 'grocery' && openShoppingCount > 0 && <b>{openShoppingCount}</b>}</button>; })}</nav>}
      {activeGuide && <BuyingGuide guide={activeGuide.guide} amountLabel={activeGuide.amount} onClose={() => setActiveGuide(undefined)} />}
      {toast && <div key={`${toast.tone}:${toast.message}`} className={`toast${toast.tone === 'error' ? ' toast--error' : ''}`} role={toast.tone === 'error' ? 'alert' : 'status'}>{toast.tone === 'error' ? <CircleAlert aria-hidden="true" /> : <Check aria-hidden="true" />}<span>{toast.message}</span></div>}
      {sync.signingOut && <SignOutStatus />}
    </div>
  );
}

export default App;
