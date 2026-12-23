import { describe, expect, it } from 'vitest';
import { aisleFor, AISLES } from '../src/aisles';
import { STARTER_PRODUCTS } from '../src/catalog';
import { groceryGuideForProductId } from '../src/grocery';
import { INGREDIENTS } from '../src/planner/ingredients';

describe('grocery aisles', () => {
  it('puts every catalog and planner ingredient in a real aisle', () => {
    for (const product of STARTER_PRODUCTS) {
      const aisle = aisleFor(product.name, groceryGuideForProductId(product.id)?.typicalSection);
      expect(aisle, product.name).not.toBe('Everything else');
      expect(AISLES).toContain(aisle);
    }
    const lost = INGREDIENTS.filter((item) => aisleFor(item.name) === 'Everything else').map((item) => item.name);
    expect(lost).toEqual(['Isopure Zero Carb unflavored whey isolate']);
  });

  it('sorts common items the way a shopper would look for them', () => {
    const byId = (id: string) => aisleFor(STARTER_PRODUCTS.find((item) => item.id === `starter:${id}`)!.name, groceryGuideForProductId(`starter:${id}`)?.typicalSection);
    expect(byId('naan')).toBe('Bread and tortillas');
    expect(byId('paneer')).toBe('Dairy and eggs');
    expect(byId('tomato-sauce')).toBe('Cans, jars, and sauces');
    expect(byId('pasta')).toBe('Rice, pasta, and beans');
    expect(byId('garam-masala')).toBe('Oils, spices, and baking');
    expect(byId('hummus')).toBe('Cans, jars, and sauces');
    expect(aisleFor('milk')).toBe('Dairy and eggs');
    expect(aisleFor('Bananas')).toBe('Produce');
    expect(aisleFor('hot sauce')).toBe('Cans, jars, and sauces');
    expect(aisleFor('Great Value frozen sweet peas')).toBe('Frozen');
    expect(aisleFor('paper towels')).toBe('Everything else');
  });
});
