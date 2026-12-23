import type { Nutrition } from '../model';
import type { DailyTargets } from './types';
import { addNutrition, roundNutrition, scaleNutrition, ZERO_NUTRITION } from '../nutrition';

export const DAILY_TARGETS: DailyTargets = Object.freeze({
  calories: 2350,
  proteinG: 160,
  carbsG: 280,
  fatG: 65,
  fiberG: 35,
});

export const KCAL_TOLERANCE = 0.05;
export const PROTEIN_FLOOR_G = 155;

export const LEDGER_KEYS = ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG'] as const;
export type LedgerKey = (typeof LEDGER_KEYS)[number];

export const LEDGER_LABELS: Readonly<Record<LedgerKey, string>> = {
  calories: 'Calories',
  proteinG: 'Protein',
  carbsG: 'Carbs',
  fatG: 'Fat',
  fiberG: 'Fiber',
};

/** Allowed range for each goal a person can set. */
export const TARGET_LIMITS: Readonly<Record<LedgerKey, readonly [number, number]>> = {
  calories: [1000, 6000],
  proteinG: [20, 400],
  carbsG: [20, 900],
  fatG: [15, 300],
  fiberG: [5, 100],
};

export function validTargets(value: unknown): DailyTargets | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  const result = {} as Record<LedgerKey, number>;
  for (const key of LEDGER_KEYS) {
    const amount = raw[key];
    const [low, high] = TARGET_LIMITS[key];
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < low || amount > high) return undefined;
    result[key] = Math.round(amount);
  }
  return result;
}

export const LEDGER_UNITS: Readonly<Record<LedgerKey, string>> = {
  calories: 'kcal',
  proteinG: 'g',
  carbsG: 'g',
  fatG: 'g',
  fiberG: 'g',
};

export function nutritionForGrams(nutrition: Nutrition, referenceGrams: number, grams: number): Nutrition {
  const scale = referenceGrams > 0 ? grams / referenceGrams : 0;
  return scaleNutrition(nutrition, scale);
}

export function sumNutrition(parts: readonly Nutrition[]): Nutrition {
  return parts.reduce((total, part) => addNutrition(total, part), ZERO_NUTRITION);
}

export function perServing(total: Nutrition, servings: number): Nutrition {
  return roundNutrition(scaleNutrition(total, 1 / Math.max(1, servings)), 1);
}

export type LedgerTone = 'under' | 'on' | 'over';

/** Going past the protein or fiber goal is fine, so only calories, carbs and fat can be over. */
export function ledgerTone(actual: number, target: number, key: LedgerKey = 'calories'): LedgerTone {
  if (target <= 0) return 'on';
  const ratio = actual / target;
  if (ratio < 1 - KCAL_TOLERANCE) return 'under';
  if (ratio > 1 + KCAL_TOLERANCE && key !== 'proteinG' && key !== 'fiberG') return 'over';
  return 'on';
}

export function kcalWithinTolerance(calories: number): boolean {
  const low = DAILY_TARGETS.calories * (1 - KCAL_TOLERANCE);
  const high = DAILY_TARGETS.calories * (1 + KCAL_TOLERANCE);
  return calories >= low && calories <= high;
}

export function proteinMeetsFloor(proteinG: number): boolean {
  return proteinG >= PROTEIN_FLOOR_G;
}
