import type { Nutrition, RecipeIngredient } from '../model';
import { STARTER_RECIPES } from '../catalog';
import { amountHint } from '../method';
import { addNutrition, ZERO_NUTRITION } from '../nutrition';
import { DAILY_TARGETS, LEDGER_KEYS, type LedgerKey } from './macros';
import { plannerRecipeById, type PlannerIngredient, type PlannerRecipe } from './recipes';
import {
  eatOutSlot,
  MEAL_SLOTS,
  recipeSlot,
  type DayPlan,
  type MealSlot,
  type MealSlotId,
  type WeekPlan,
} from './types';

const EATING_OUT_NOTE = 'Eating out.';

/** A ready-made week, Monday to Sunday. */
const SAMPLE_WEEK: ReadonlyArray<Readonly<Record<MealSlotId, MealSlot>>> = [
  sampleDay('plan:cottage-bhurji-toast', recipeSlot('plan:daring-honey-rice'), 'plan:yogurt-toast-snack', 'plan:cottage-toast-snack'),
  sampleDay('plan:egg-spinach-breakfast', eatOutSlot(EATING_OUT_NOTE), 'plan:yogurt-toast-snack', 'plan:cottage-toast-snack'),
  sampleDay('plan:egg-spinach-breakfast', recipeSlot('plan:korean-riblet-bowl'), 'plan:yogurt-toast-snack', 'plan:cottage-yogurt-snack'),
  sampleDay('plan:egg-spinach-breakfast', recipeSlot('plan:crispy-garlic-butter-chikn'), 'plan:yogurt-toast-snack', 'plan:cottage-toast-snack'),
  sampleDay('plan:egg-spinach-breakfast', recipeSlot('plan:teriyaki-honey-bowl'), 'plan:cottage-toast-snack', 'plan:tofu-65'),
  sampleDay('plan:cottage-bhurji-toast', recipeSlot('plan:garlic-vodka-rigatoni'), 'plan:cottage-toast-snack', 'plan:cottage-toast-snack'),
  sampleDay('plan:egg-spinach-breakfast', recipeSlot('plan:daring-honey-rice'), 'plan:cottage-toast-snack', 'plan:yogurt-toast-snack'),
];

function sampleDay(breakfast: string, lunch: MealSlot, snack: string, extraSnack: string): Record<MealSlotId, MealSlot> {
  return { breakfast: recipeSlot(breakfast), lunch, snack: recipeSlot(snack), extraSnack: recipeSlot(extraSnack) };
}

export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(value: string, days: number): string {
  const date = parseDate(value);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

export function mondayOf(date: Date): string {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return isoDate(start);
}

function weekFrom(monday: string, slots: (index: number) => DayPlan['slots']): WeekPlan {
  return { weekStart: monday, days: Array.from({ length: 7 }, (_, index) => ({ date: addDays(monday, index), slots: slots(index) })) };
}

export function defaultWeekPlan(today = new Date()): WeekPlan {
  return weekFrom(mondayOf(today), (index) => SAMPLE_WEEK[index]);
}

export function emptyWeekPlan(today = new Date()): WeekPlan {
  const empty: MealSlot = { kind: 'empty' };
  return weekFrom(mondayOf(today), () => ({ breakfast: empty, lunch: empty, snack: empty, extraSnack: empty }));
}

/** Same meals, moved to the week that contains today. */
export function thisWeek(plan: WeekPlan, today = new Date()): WeekPlan {
  const monday = mondayOf(today);
  const planMonday = mondayOf(parseDate(plan.days[0]?.date ?? plan.weekStart));
  if (planMonday === monday) return plan;
  const shift = Math.round((parseDate(monday).getTime() - parseDate(planMonday).getTime()) / 86_400_000);
  return { ...plan, weekStart: monday, days: plan.days.map((day) => ({ ...day, date: addDays(day.date, shift) })) };
}

export interface ResolvedIngredient {
  readonly name: string;
  readonly amountLabel: string;
  readonly grams?: number;
  readonly estimated: boolean;
  readonly sourceLabel: string;
  readonly sourceUrl?: string;
  readonly sourceNote: string;
  readonly walmartUrl?: string;
  /** What to buy when the recipe amount is cooked or drained. */
  readonly shopLabel?: string;
}

export interface ResolvedMeal {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly cuisine: string;
  readonly tags: readonly string[];
  readonly prepMinutes: number;
  readonly cookMinutes: number;
  readonly servings: number;
  readonly steps: readonly string[];
  readonly ingredients: readonly ResolvedIngredient[];
  readonly nutrition: Nutrition;
  readonly estimated: boolean;
  readonly catalog: 'planner' | 'starter';
}

function fromPlanner(recipe: PlannerRecipe): ResolvedMeal {
  return {
    id: recipe.id,
    title: recipe.title,
    description: recipe.description,
    cuisine: recipe.cuisine,
    tags: recipe.tags,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    servings: recipe.servings,
    steps: recipe.steps,
    ingredients: recipe.ingredients.map(fromPlannerIngredient),
    nutrition: recipe.nutritionPerServing,
    estimated: recipe.estimated,
    catalog: 'planner',
  };
}

function fromPlannerIngredient(ingredient: PlannerIngredient): ResolvedIngredient {
  return {
    name: ingredient.name,
    amountLabel: ingredient.amountLabel,
    grams: ingredient.grams,
    estimated: ingredient.estimated,
    sourceLabel: ingredient.sourceLabel,
    ...(ingredient.sourceUrl ? { sourceUrl: ingredient.sourceUrl } : {}),
    sourceNote: ingredient.sourceNote,
    ...(ingredient.walmartUrl ? { walmartUrl: ingredient.walmartUrl } : {}),
  };
}

function shopLabel(ingredient: RecipeIngredient): { shopLabel?: string } {
  const grams = Math.round((ingredient.snapshot?.serving.grams ?? 0) * (ingredient.snapshot?.servings ?? 0));
  const hint = amountHint(ingredient.productId?.replace('starter:', '') ?? '', grams);
  return hint ? { shopLabel: hint } : {};
}

export function resolveMeal(recipeId: string): ResolvedMeal | undefined {
  const planner = plannerRecipeById(recipeId);
  if (planner) return fromPlanner(planner);
  const starter = STARTER_RECIPES.find((recipe) => recipe.id === recipeId);
  if (!starter) return undefined;
  return {
    id: starter.id,
    title: starter.title,
    description: starter.description,
    cuisine: starter.cuisine,
    tags: starter.tags,
    prepMinutes: starter.prepMinutes,
    cookMinutes: starter.cookMinutes,
    servings: starter.servings,
    steps: starter.steps,
    ingredients: starter.ingredients.map((ingredient) => ({
      name: ingredient.name,
      amountLabel: ingredient.amountLabel,
      ...shopLabel(ingredient),
      estimated: false,
      sourceLabel: ingredient.snapshot?.provenance.providerName ?? 'Typical value',
      ...(ingredient.snapshot?.provenance.sourceUrl ? { sourceUrl: ingredient.snapshot.provenance.sourceUrl } : {}),
      sourceNote: ingredient.snapshot?.provenance.warnings.join(' ') || '',
    })),
    nutrition: starter.nutritionPerServing,
    estimated: false,
    catalog: 'starter',
  };
}

export interface DayLedger {
  readonly nutrition: Nutrition;
  readonly flex: boolean;
  readonly loggedMeals: number;
  readonly openSlots: number;
}

export function dayLedger(dayPlan: DayPlan): DayLedger {
  const parts: Nutrition[] = [];
  let openSlots = 0;
  let flex = false;
  for (const slotId of MEAL_SLOTS) {
    const slot = dayPlan.slots[slotId];
    if (slot.kind === 'eat-out') {
      flex = true;
      continue;
    }
    if (slot.kind === 'empty') {
      openSlots += 1;
      continue;
    }
    const meal = resolveMeal(slot.recipeId);
    if (!meal) {
      openSlots += 1;
      continue;
    }
    parts.push(meal.nutrition);
  }
  return {
    nutrition: parts.reduce((total, part) => addNutrition(total, part), ZERO_NUTRITION),
    flex,
    loggedMeals: parts.length,
    openSlots,
  };
}

export function weekLedgers(plan: WeekPlan): readonly DayLedger[] {
  return plan.days.map(dayLedger);
}

export function sumLedgers(ledgers: readonly DayLedger[]): Nutrition {
  return ledgers.reduce((total, ledger) => addNutrition(total, ledger.nutrition), ZERO_NUTRITION);
}

export function averageLedger(total: Nutrition, days: number): Nutrition {
  const divisor = Math.max(1, days);
  return {
    calories: total.calories / divisor,
    proteinG: total.proteinG / divisor,
    carbsG: total.carbsG / divisor,
    fatG: total.fatG / divisor,
    saturatedFatG: total.saturatedFatG / divisor,
    fiberG: total.fiberG / divisor,
    sugarG: total.sugarG / divisor,
    sodiumMg: total.sodiumMg / divisor,
  };
}

export interface GroceryLine {
  readonly key: string;
  readonly name: string;
  readonly amountLabel: string;
  readonly estimated: boolean;
  readonly sourceLabel: string;
  readonly sourceNote: string;
  readonly walmartUrl?: string;
}

export function weekGrocery(plan: WeekPlan): GroceryLine[] {
  const grouped = new Map<string, { name: string; labels: string[]; grams: number; weighed: boolean; estimated: boolean; sourceLabels: string[]; sourceNotes: string[]; walmartUrl?: string }>();
  const timesPlanned = new Map<string, number>();
  for (const dayPlan of plan.days) {
    for (const slotId of MEAL_SLOTS) {
      const slot = dayPlan.slots[slotId];
      if (slot.kind === 'recipe') timesPlanned.set(slot.recipeId, (timesPlanned.get(slot.recipeId) ?? 0) + 1);
    }
  }
  for (const [recipeId, times] of timesPlanned) {
    const meal = resolveMeal(recipeId);
    if (!meal) continue;
    // A recipe that makes four servings only has to be cooked once for four slots.
    for (let batch = 0; batch < Math.ceil(times / meal.servings); batch += 1) {
      for (const ingredient of meal.ingredients) {
        const key = ingredient.name.trim().toLowerCase();
        const hasGrams = typeof ingredient.grams === 'number';
        const current = grouped.get(key) ?? {
          name: ingredient.name,
          labels: [],
          grams: 0,
          weighed: true,
          estimated: false,
          sourceLabels: [],
          sourceNotes: [],
        };
        current.labels.push(ingredient.shopLabel ?? ingredient.amountLabel);
        if (hasGrams) current.grams += ingredient.grams ?? 0;
        else current.weighed = false;
        current.estimated = current.estimated || ingredient.estimated;
        if (ingredient.sourceLabel && !current.sourceLabels.includes(ingredient.sourceLabel)) current.sourceLabels.push(ingredient.sourceLabel);
        if (ingredient.sourceNote && !current.sourceNotes.includes(ingredient.sourceNote)) current.sourceNotes.push(ingredient.sourceNote);
        if (ingredient.walmartUrl && !current.walmartUrl) current.walmartUrl = ingredient.walmartUrl;
        grouped.set(key, current);
      }
    }
  }
  return [...grouped.values()]
    .map((item) => ({
      key: item.name.toLowerCase(),
      name: item.name,
      amountLabel: item.weighed && item.grams > 0 ? shopWeight(item.name, item.grams) : countedLabels(item.labels),
      estimated: item.estimated,
      sourceLabel: item.sourceLabels.join('; '),
      sourceNote: item.sourceNotes.join(' '),
      ...(item.walmartUrl ? { walmartUrl: item.walmartUrl } : {}),
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function countedLabels(labels: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].map(([label, count]) => (count > 1 ? `${count} × ${label}` : label)).join(' + ');
}

/** Grams with pounds or ounces alongside, since that's how US stores label packs. */
function shopWeight(name: string, grams: number): string {
  if (name === 'Egg') return `${Math.round(grams / 50)} large eggs`;
  const metric = `${new Intl.NumberFormat('en-US').format(Number(trimGrams(grams)))} g`;
  if (grams >= 454) return `${metric} (${(grams / 453.6).toFixed(1)} lb)`;
  if (grams >= 100) return `${metric} (${Math.round(grams / 28.35)} oz)`;
  return metric;
}

function trimGrams(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function replaceSlot(plan: WeekPlan, date: string, slotId: MealSlotId, slot: MealSlot): WeekPlan {
  return {
    ...plan,
    days: plan.days.map((dayPlan) => dayPlan.date === date
      ? { ...dayPlan, slots: { ...dayPlan.slots, [slotId]: slot } }
      : dayPlan),
  };
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const FALLBACK_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function formatDayLabel(date: string, index: number): { weekday: string; monthDay: string } {
  const [yearText, monthText, dayText] = date.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const valid = Number.isInteger(year)
    && month >= 1
    && month <= 12
    && day >= 1
    && day <= 31
    && parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
  return {
    weekday: valid ? WEEKDAY_NAMES[parsed.getUTCDay()] : (FALLBACK_WEEKDAYS[index] ?? 'Day'),
    monthDay: `${MONTH_NAMES[month - 1] ?? ''} ${Number.isFinite(day) ? day : ''}`.trim(),
  };
}

function englishList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;
}

export function weekHeading(plan: WeekPlan): string {
  const start = plan.days[0]?.date ?? plan.weekStart;
  return `Week of ${formatDayLabel(start, 0).monthDay}`;
}

export function ledgerRows(
  nutrition: Nutrition,
  targets: Readonly<Record<LedgerKey, number>> = DAILY_TARGETS,
): ReadonlyArray<{ key: LedgerKey; actual: number; target: number }> {
  return LEDGER_KEYS.map((key) => ({
    key,
    actual: nutrition[key],
    target: targets[key],
  }));
}

/** Weekdays left out of the average because a meal is eaten out. */
export function skippedDays(plan: WeekPlan): string {
  return englishList(plan.days
    .filter((day) => MEAL_SLOTS.some((slotId) => day.slots[slotId].kind === 'eat-out'))
    .map((day) => formatDayLabel(day.date, plan.days.indexOf(day)).weekday));
}

export function isEmptyWeek(plan: WeekPlan): boolean {
  return plan.days.every((day) => MEAL_SLOTS.every((slotId) => day.slots[slotId].kind === 'empty'));
}
