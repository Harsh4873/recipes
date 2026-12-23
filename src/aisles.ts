/** Store aisles in the order you'd walk them, so the grocery list reads top to bottom. */
export const AISLES = [
  'Produce',
  'Bread and tortillas',
  'Dairy and eggs',
  'Tofu and meat alternatives',
  'Frozen',
  'Rice, pasta, and beans',
  'Cans, jars, and sauces',
  'Oils, spices, and baking',
  'Everything else',
] as const;
export type Aisle = (typeof AISLES)[number];

/** The buying guides name a section; several of them are the same aisle. */
const FROM_SECTION: ReadonlyArray<readonly [RegExp, Aisle]> = [
  [/produce/i, 'Produce'],
  [/^pasta/i, 'Rice, pasta, and beans'],
  [/tortilla|bakery|flatbread|international freezer/i, 'Bread and tortillas'],
  [/meat alternatives/i, 'Tofu and meat alternatives'],
  [/dairy|yogurt|cheese/i, 'Dairy and eggs'],
  [/frozen/i, 'Frozen'],
  [/spice|cooking oil/i, 'Oils, spices, and baking'],
  [/canned tomatoes|canned cooking|dips|nut butter|sauce|stock/i, 'Cans, jars, and sauces'],
  [/bean|grain|rice|pasta|dry goods/i, 'Rice, pasta, and beans'],
];

/** For branded items and anything typed in by hand. First match wins. */
const FROM_NAME: ReadonlyArray<readonly [RegExp, Aisle]> = [
  [/\bfrozen\b|riced cauliflower|ice cream/i, 'Frozen'],
  [/\b(?:tofu|tempeh|seitan|daring|morningstar|grillers|riblets?|chik'?n|veggie (?:burgers?|patt(?:y|ies)))\b/i, 'Tofu and meat alternatives'],
  [/\b(?:bread|buns?|rolls?|tortillas?|pitas?|naan|roti|parathas?|bagels?|wraps?)\b/i, 'Bread and tortillas'],
  [/\b(?:peanut butter|almond butter|coconut milk|tomato paste|crushed tomatoes|canned|sauce|salsa|hummus|ketchup|mustard|mayo|pickles?|broth|stock|teriyaki|marinade|jam|syrup)\b/i, 'Cans, jars, and sauces'],
  [/\b(?:milk|yogurt|cheese|cheddar|mozzarella|paneer|butter|cream|eggs?|kraft singles)\b/i, 'Dairy and eggs'],
  [/\b(?:rice|pasta|rigatoni|penne|spaghetti|noodles?|quinoa|oats|lentils?|dal|beans?|chickpeas?|cereal)\b/i, 'Rice, pasta, and beans'],
  [/\b(?:oil|salt|oregano|cumin|turmeric|paprika|masala|seasoning|powder|flour|sugar|honey|chia|flax(?:seed)?|vinegar|black pepper)\b/i, 'Oils, spices, and baking'],
  [/\b(?:onions?|garlic|ginger|tomato(?:es)?|lettuce|peppers?|potato(?:es)?|lemons?|limes?|mushrooms?|spinach|cilantro|carrots?|cucumbers?|avocados?|bananas?|apples?|berr(?:y|ies)|basil|broccoli|cauliflower|kale|cabbage|celery|chil(?:i|e)s?)\b/i, 'Produce'],
];

export function aisleFor(name: string, section?: string): Aisle {
  if (section) {
    const known = FROM_SECTION.find(([pattern]) => pattern.test(section));
    if (known) return known[1];
  }
  return FROM_NAME.find(([pattern]) => pattern.test(name))?.[1] ?? 'Everything else';
}
