/**
 * Cooking steps and one-line summaries for the catalog. Amounts live in the ingredient list
 * (and change with the number of servings), so the steps only name the ingredients.
 */
export type Method = 'bowl' | 'tray' | 'pasta' | 'curry' | 'bake' | 'wrap' | 'skillet' | 'stew';

export interface MethodSpec {
  readonly id: string;
  readonly title: string;
  readonly method: Method;
}

const NAMES: Readonly<Record<string, string>> = {
  'tofu-firm': 'tofu',
  eggs: 'eggs',
  'greek-yogurt': 'yogurt',
  cheddar: 'cheddar',
  mozzarella: 'mozzarella',
  edamame: 'edamame',
  lentils: 'lentils',
  'basmati-rice': 'rice',
  'chickpea-pasta': 'chickpea pasta',
  naan: 'naan',
  'mixed-vegetables': 'mixed vegetables',
  broccoli: 'broccoli',
  spinach: 'spinach',
  'green-peas': 'peas',
  mushrooms: 'mushrooms',
  ginger: 'ginger',
  'coconut-milk': 'coconut milk',
  'vegetable-broth': 'vegetable broth',
  'italian-seasoning': 'Italian seasoning',
  'cajun-seasoning': 'Cajun seasoning',
  'berbere-seasoning': 'berbere',
  lemon: 'lemon juice',
};
const FLATBREADS = ['whole-wheat-tortilla', 'fajita-tortillas', 'corn-tortillas', 'naan', 'paratha', 'pita'] as const;
const FLATBREAD_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  'whole-wheat-tortilla': ['tortilla', 'tortillas'],
  'fajita-tortillas': ['tortilla', 'tortillas'],
  'corn-tortillas': ['corn tortilla', 'corn tortillas'],
  naan: ['naan', 'naan'],
  paratha: ['paratha', 'parathas'],
  pita: ['pita', 'pitas'],
};
const FLATBREAD_GRAMS: Readonly<Record<string, number>> = {
  'whole-wheat-tortilla': 56, 'fajita-tortillas': 42, 'corn-tortillas': 26, naan: 90, paratha: 80, pita: 60,
};
const GRAINS = ['basmati-rice', 'brown-rice', 'quinoa', 'pasta', 'chickpea-pasta'] as const;
const POTATOES = ['potato', 'sweet-potato'] as const;
const CANNED_BEANS = ['chickpeas', 'black-beans', 'kidney-beans', 'pinto-beans'] as const;
const LENTILS = ['lentils', 'red-lentils', 'chana-dal', 'urad-dal'] as const;
const BROWNED = ['tofu-firm', 'paneer', 'tempeh', 'seitan'] as const;
const SOFTENED = ['onion', 'bell-pepper', 'mushrooms'] as const;
const AROMATICS = ['garlic', 'ginger'] as const;
const VEGETABLES = ['edamame', 'broccoli', 'mixed-vegetables', 'green-peas', 'spinach', 'tomato'] as const;
const SAUCE = ['tomato-sauce', 'tomato-paste', 'coconut-milk', 'vegetable-broth', 'peanut-butter', 'soy-sauce'] as const;
const MELTING = ['cheddar', 'mozzarella'] as const;
const TOPPINGS = ['cottage-cheese', 'greek-yogurt', 'hummus', 'salsa', 'hot-sauce', 'lemon'] as const;
const SPICES = [
  'curry-powder', 'garam-masala', 'taco-seasoning', 'italian-seasoning', 'shawarma-seasoning',
  'cajun-seasoning', 'berbere-seasoning', 'ras-el-hanout', 'jerk-seasoning', 'smoked-paprika',
] as const;

/** The word the steps use for an ingredient. Breads can be singular or plural, so this is the shared part. */
export function methodName(id: string): string {
  return FLATBREAD_NAMES[id]?.[0].split(' ').at(-1) ?? (id === 'eggs' ? 'egg' : NAMES[id] ?? id.replaceAll('-', ' '));
}

export function listed(values: readonly string[]): string {
  if (values.length <= 1) return values[0] ?? '';
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(', ')}, and ${values.at(-1)}`;
}

function capital(text: string): string {
  return `${text[0].toUpperCase()}${text.slice(1)}`;
}

type Amounts = ReadonlyMap<string, number>;

class Plate {
  constructor(private readonly amounts: Amounts) {}
  has(id: string): boolean { return this.amounts.has(id); }
  pick(...groups: readonly (string | readonly string[])[]): string[] {
    return groups.flat().filter((id) => this.amounts.has(id));
  }
  name(id: string): string {
    const bread = FLATBREAD_NAMES[id];
    if (bread) return (this.amounts.get(id) ?? 0) / FLATBREAD_GRAMS[id] < 1.5 ? bread[0] : bread[1];
    return NAMES[id] ?? id.replaceAll('-', ' ');
  }
  the(ids: readonly string[]): string { return `the ${listed(ids.map((id) => this.name(id)))}`; }
}

function heat(plate: Plate, pan: string): string {
  return plate.has('olive-oil') ? `Heat the olive oil in a ${pan} over medium-high heat.` : `Heat a nonstick ${pan} over medium-high heat.`;
}

/** Starches, beans and proteins that need a head start. */
function prepare(plate: Plate): string[] {
  const start: string[] = [];
  for (const id of plate.pick(['basmati-rice', 'brown-rice', 'quinoa'])) {
    start.push(`Cook the ${plate.name(id)}, or warm up leftover ${plate.name(id)}.`);
  }
  if (plate.has('pasta')) start.push('Boil the pasta until just tender, then drain it.');
  if (plate.has('chickpea-pasta')) start.push('Boil the chickpea pasta as the packet says, then drain it.');
  for (const id of plate.pick(POTATOES)) {
    start.push(`Cut the ${plate.name(id)} into 2 cm pieces and microwave them, covered with a splash of water, for 6 to 9 minutes until a fork goes in easily.`);
  }
  if (plate.has('lentils')) start.push('Boil the lentils for 20 to 25 minutes until tender, then drain them.');
  if (plate.has('red-lentils')) start.push('Simmer the red lentils for 12 to 15 minutes until soft, then drain off any extra water.');
  if (plate.has('chana-dal')) start.push('Cook the chana dal until soft. A pressure cooker is quickest; on the stove, start it well ahead.');
  if (plate.has('urad-dal')) start.push('Cook the urad dal until completely soft. A pressure cooker is quickest; on the stove, start it well ahead.');
  const beans = plate.pick(CANNED_BEANS);
  if (beans.length > 0) start.push(`Drain and rinse ${plate.the(beans)}.`);
  if (plate.has('kidney-beans')) start.push('If you use dry kidney beans, soak them for 5 hours, boil them hard in fresh water for at least 10 minutes, then simmer until soft. Undercooked ones can make you ill.');

  const cut: string[] = [];
  if (plate.has('tofu-firm')) cut.push('Press the tofu in a towel for 10 minutes, then cut it into cubes.');
  const cubes = plate.pick(['paneer', 'tempeh', 'seitan']);
  if (cubes.length > 0) cut.push(`Cut ${plate.the(cubes)} into bite-size pieces.`);
  if (plate.has('edamame')) cut.push('Boil the edamame for 4 to 5 minutes, then drain them.');
  return [start.join(' '), cut.join(' ')].filter(Boolean);
}

/** Brown the protein, soften the vegetables, bloom the spices, then add whatever only needs warming. */
function cookFilling(plate: Plate, pan: string, warm: readonly string[] = plate.pick(CANNED_BEANS, LENTILS, VEGETABLES)): string[] {
  const browned = plate.pick(BROWNED);
  const softened = plate.pick(SOFTENED);
  const flavor = plate.pick(AROMATICS, SPICES);
  const steps: string[] = [];
  const first = [...browned, ...softened];
  if (first.length > 0) {
    steps.push(`${heat(plate, pan)} Cook ${plate.the(first)} for ${browned.length > 0 ? '7 to 9 minutes, until browned' : '5 minutes, until soft'}.`);
    if (flavor.length > 0 && warm.length > 0) steps.push(`Add ${plate.the(flavor)} and stir for 1 minute, then add ${plate.the(warm)} and cook for 4 to 5 minutes, until hot.`);
    else if (flavor.length > 0) steps.push(`Add ${plate.the(flavor)} and stir for 1 minute.`);
    else if (warm.length > 0) steps.push(`Add ${plate.the(warm)} and cook for 4 to 5 minutes, until hot.`);
    return steps;
  }
  if (warm.length === 0) return steps;
  steps.push(flavor.length > 0
    ? `${heat(plate, pan)} Stir ${plate.the(flavor)} for 30 seconds, then add ${plate.the(warm)} and cook for 5 minutes, until hot.`
    : `${heat(plate, pan)} Cook ${plate.the(warm)} for 5 minutes, until hot.`);
  return steps;
}

function sauceStep(plate: Plate, ids: readonly string[], minutes: string): string | undefined {
  if (ids.length === 0) return undefined;
  const thick = ids.some((id) => id === 'tomato-paste' || id === 'peanut-butter');
  const thin = ids.some((id) => id === 'tomato-sauce' || id === 'coconut-milk' || id === 'vegetable-broth');
  if (ids.length === 1 && ids[0] === 'soy-sauce') return 'Stir in the soy sauce and toss to coat.';
  return `Stir in ${plate.the(ids)}${thick && !thin ? ' with a splash of water' : ''} and simmer for ${minutes}.`;
}

function meltStep(plate: Plate): string | undefined {
  const melting = plate.pick(MELTING);
  return melting.length > 0 ? `Turn the heat to low, add ${plate.the(melting)}, and cover for 2 minutes until it melts.` : undefined;
}

/** "with the yogurt and salsa" for whatever goes on cold at the end. */
function toppings(plate: Plate, ids: readonly string[] = plate.pick(TOPPINGS)): string {
  return ids.length > 0 ? plate.the(ids) : '';
}

function eggs(plate: Plate): string | undefined {
  return plate.has('eggs') ? 'Beat the eggs and scramble them in a nonstick pan until fully set (160°F / 71°C). Set them aside.' : undefined;
}

function pushAll(steps: string[], ...values: readonly (string | undefined)[]): void {
  for (const value of values) if (value) steps.push(value);
}

function burger(plate: Plate): string[] {
  return [
    ...prepare(plate),
    'Mash the black beans with the egg, onion, and smoked paprika, then shape two patties.',
    'Heat the olive oil in a pan and fry the patties for 5 to 6 minutes per side, until firm and cooked through (160°F / 71°C).',
    'Put the cheddar on the patties for the last minute and toast the pitas.',
    `Tuck the patties into the pitas and serve with the potato and salsa.`,
  ];
}

function casserole(plate: Plate): string[] {
  return [
    'Heat the oven to 400°F (205°C).',
    ...prepare(plate),
    'Stir the quinoa, black beans, and taco seasoning together. Cut the corn tortillas into wide strips.',
    'Layer the tomato sauce, tortilla strips, bean mix, and cheddar in a baking dish until everything is used.',
    'Bake for 20 minutes, rest for 5 minutes, then spoon on the salsa.',
  ];
}

function enchiladas(plate: Plate): string[] {
  const warm = plate.pick(CANNED_BEANS, LENTILS, POTATOES, VEGETABLES);
  return [
    'Heat the oven to 400°F (205°C) and spread the tomato sauce over the bottom of a baking dish.',
    ...prepare(plate),
    ...cookFilling(plate, 'pan', warm),
    `Warm ${plate.the(plate.pick(FLATBREADS))}, fill them, roll them up, and set them seam side down in the sauce.`,
    `Top with ${plate.the(plate.pick(MELTING))} and bake for 18 to 20 minutes, until bubbling. Spoon on the salsa.`,
  ];
}

function stuffedPeppers(plate: Plate): string[] {
  return [
    'Heat the oven to 400°F (205°C). Halve the bell peppers, take out the seeds, and bake them cut side up for 10 minutes.',
    ...prepare(plate),
    'Mix the quinoa, black beans, taco seasoning, and olive oil for the filling.',
    'Fill the peppers, top with the cheddar, and bake for 15 minutes.',
    'Rest for 5 minutes, then spoon on the salsa.',
  ];
}

function moussaka(plate: Plate): string[] {
  return [
    'Heat the oven to 400°F (205°C).',
    ...prepare(plate),
    `${heat(plate, 'pan')} Cook the onion for 5 minutes, then add the lentils, shawarma seasoning, and tomato sauce and simmer for 5 minutes.`,
    'Spread the potato in a baking dish, spoon over the lentils, then the cottage cheese, and top with the mozzarella.',
    'Bake for 22 to 25 minutes, until bubbling. Rest for 5 minutes and finish with the lemon juice.',
  ];
}

function shepherdsBake(plate: Plate): string[] {
  return [
    'Heat the oven to 400°F (205°C).',
    ...prepare(plate),
    'Mash the potato with the cottage cheese until mostly smooth.',
    `${heat(plate, 'pan')} Cook the onion for 5 minutes, then add the lentils, peas, vegetable broth, and Italian seasoning and simmer until thick, about 8 minutes.`,
    'Spread the lentils in a baking dish, cover with the mash, and bake for 20 minutes. Rest for 5 minutes before serving.',
  ];
}

function naanPizza(plate: Plate, saladOnTheSide: boolean): string[] {
  if (saladOnTheSide) {
    return [
      'Heat the oven to 425°F (220°C) and put the naan on a lined tray.',
      ...prepare(plate),
      'Spread the naan with the tomato sauce, top with the mozzarella, and sprinkle over the garam masala.',
      'Bake for 10 to 12 minutes, until the cheese bubbles and the edges are crisp.',
      `${heat(plate, 'pan')} Warm the garlic, chickpeas, and spinach for 4 to 5 minutes and serve alongside.`,
    ];
  }
  const cooked = plate.pick(BROWNED, SOFTENED);
  return [
    'Heat the oven to 425°F (220°C) and put the naan on a lined tray.',
    ...prepare(plate),
    `${heat(plate, 'pan')} Cook ${plate.the(cooked)} with ${plate.the(plate.pick(AROMATICS, SPICES))} for 6 to 8 minutes, until browned.`,
    `Spread the naan with the tomato sauce, add ${plate.the(cooked)}, and top with the mozzarella.`,
    'Bake for 10 to 12 minutes, until the cheese bubbles and the edges are crisp. Rest for 2 minutes, then slice.',
  ];
}

function pitaMelts(plate: Plate): string[] {
  const soup = plate.has('vegetable-broth');
  const cheese = plate.the(plate.pick(MELTING));
  if (soup) {
    const warm = plate.pick(CANNED_BEANS, LENTILS, VEGETABLES);
    return [
      'Heat the oven to 425°F (220°C).',
      ...prepare(plate),
      ...cookFilling(plate, 'pot', warm),
      'Stir in the tomato sauce and vegetable broth and simmer for 12 to 15 minutes to make the soup.',
      `Split ${plate.the(['pita'])}, spoon in some of the beans, add ${cheese}, and bake for 6 to 8 minutes until melted.`,
      'Serve the pitas with the rest of the soup for dipping.',
    ];
  }
  return [
    'Heat the oven to 425°F (220°C).',
    ...prepare(plate),
    ...cookFilling(plate, 'pan'),
    'Stir in the tomato sauce and cook for 3 minutes, until most of the liquid is gone.',
    `Split ${plate.the(['pita'])}, fill, add ${cheese}, and bake for 6 to 8 minutes until melted.`,
  ];
}

function quesadillas(plate: Plate): string[] {
  const crunchwrap = plate.has('corn-tortillas');
  const cheese = plate.the(plate.pick(MELTING));
  const cold = toppings(plate);
  return [
    ...prepare(plate),
    ...cookFilling(plate, 'pan'),
    crunchwrap
      ? `Lay out the large tortillas. Put the filling, ${cheese.replace(/^the /, '')}, and a corn tortilla in the middle of each, then fold the edges over the top.`
      : `Spoon the filling and ${cheese.replace(/^the /, '')} over half of each tortilla and fold it closed.`,
    'Toast in a dry pan for 2 to 3 minutes per side, until crisp and the cheese has melted.',
    ...(cold ? [`Cut in half and serve with ${cold}.`] : []),
  ];
}

function tacos(plate: Plate): string[] {
  const grains = plate.pick(GRAINS);
  const cheese = plate.pick(MELTING);
  const cold = toppings(plate);
  const steps = [...prepare(plate)];
  pushAll(steps, eggs(plate));
  steps.push(...cookFilling(plate, 'pan'));
  steps.push(`Warm ${plate.the(plate.pick(FLATBREADS))} in a dry pan for 20 to 30 seconds per side.`);
  steps.push(`Fill them with the ${plate.has('eggs') ? 'eggs and ' : ''}${plate.has('eggs') ? 'vegetables' : 'filling'}${cheese.length > 0 ? ` and ${plate.the(cheese)}` : ''}, and top with ${cold}.${grains.length > 0 ? ` Serve ${plate.the(grains)} on the side.` : ''}`);
  return steps;
}

function loadedPotatoes(plate: Plate): string[] {
  const warm = plate.pick(CANNED_BEANS, LENTILS, VEGETABLES);
  const cold = toppings(plate);
  return [
    ...prepare(plate),
    ...cookFilling(plate, 'pan', warm),
    `Pile it over ${plate.the(plate.pick(POTATOES))}, add ${plate.the(plate.pick(MELTING))}, and cover for 2 minutes until it melts.`,
    `Top with ${cold}.`,
  ];
}

function tortillaSkillet(plate: Plate): string[] {
  const bread = plate.the(plate.pick(FLATBREADS));
  return [
    ...prepare(plate),
    `Cut ${bread} into wedges and toast them in a dry pan for 3 to 4 minutes, until crisp. Set them aside.`,
    ...cookFilling(plate, 'pan'),
    `Turn the heat to low, stir the tortilla pieces back in, add ${plate.the(plate.pick(MELTING))}, and cover for 2 minutes until it melts.`,
    `Top with ${toppings(plate)}.`,
  ];
}

function mashPlate(plate: Plate): string[] {
  return [
    'Heat the oven to 425°F (220°C).',
    ...prepare(plate),
    'Toss the tofu with the olive oil and smoked paprika and roast for 20 to 25 minutes, turning once, until crisp.',
    'Warm the vegetable broth, then mash the potato with the broth and cottage cheese until smooth.',
    'Boil the peas for 3 minutes, drain them, and serve everything together.',
  ];
}

function noodleSoup(plate: Plate): string[] {
  return [
    ...prepare(plate),
    'Boil the eggs for 10 to 12 minutes until fully set, cool them in cold water, then peel and halve them.',
    'Bring the vegetable broth, soy sauce, and ginger to a simmer in a pot.',
    'Add the tofu, mushrooms, and edamame and simmer for 6 to 8 minutes.',
    'Put the pasta in a bowl, ladle over the soup, and top with the eggs and hot sauce.',
  ];
}

function burstTomatoBowl(plate: Plate): string[] {
  return [
    'Heat the olive oil in a pan over medium heat. Cook the tomato for 8 to 10 minutes, until it bursts and turns saucy.',
    'Add the garlic and Italian seasoning and stir for 1 minute, then add the spinach and cook until hot.',
    'Spoon the cottage cheese into a bowl, add the tomato and spinach, and scatter over the mozzarella.',
    `Warm ${plate.the(plate.pick(FLATBREADS))} and serve on the side.`,
  ];
}

function special(spec: MethodSpec, plate: Plate): string[] | undefined {
  const title = spec.title.toLowerCase();
  if (spec.id === 'black-bean-burger-plate') return burger(plate);
  if (spec.id === 'enchilada-quinoa-casserole') return casserole(plate);
  if (spec.id === 'crispy-tofu-mash') return mashPlate(plate);
  if (spec.id === 'miso-style-tofu-noodle-soup') return noodleSoup(plate);
  if (spec.id === 'loaded-nacho-skillet' || spec.id === 'tortilla-pea-cheddar-skillet') return tortillaSkillet(plate);
  if (spec.id === 'scout-cottage-caprese-bowl') return burstTomatoBowl(plate);
  if (title.includes('enchilada')) return enchiladas(plate);
  if (title.includes('stuffed peppers')) return stuffedPeppers(plate);
  if (title.includes('moussaka')) return moussaka(plate);
  if (title.includes('shepherd')) return shepherdsBake(plate);
  if (title.includes('pizza')) return naanPizza(plate, title.includes('salad'));
  if (title.includes('pita melts') || (title.includes('bean soup') && plate.has('pita'))) return pitaMelts(plate);
  if (title.includes('quesadilla') || title.includes('crunchwrap')) return quesadillas(plate);
  if (title.includes('taco') && plate.pick(FLATBREADS).length > 0) return tacos(plate);
  if (title.includes('loaded potato') || title.includes('chickpea potato')) return loadedPotatoes(plate);
  return undefined;
}

function serveLine(plate: Plate, bases: readonly string[], onTop: readonly string[]): string {
  // Lemon juice and hot sauce finish a plate; they don't top it.
  const finish = plate.the(onTop.filter((id) => id === 'lemon' || id === 'hot-sauce'));
  const spooned = onTop.filter((id) => id !== 'lemon' && id !== 'hot-sauce');
  const cold = spooned.length > 0 ? plate.the(onTop) : '';
  const last = spooned.length === 0 && finish !== 'the ' ? ` Finish with ${finish}.` : '';
  return `${plateLine(plate, bases, cold)}${last}`;
}

function plateLine(plate: Plate, bases: readonly string[], cold: string, verb = 'Serve over'): string {
  const breads = bases.filter((id) => (FLATBREADS as readonly string[]).includes(id));
  const others = bases.filter((id) => !breads.includes(id));
  const top = cold ? `, topped with ${cold}` : '';
  const side = breads.length > 0 ? `${others.length > 0 ? ', with' : 'Serve with'} ${plate.the(breads)} on the side` : '';
  if (others.length > 0) return `${verb} ${plate.the(others)}${top}${side}.`;
  if (side) return `${side}${cold ? ` and top with ${cold}` : ''}.`;
  return cold ? `Top with ${cold} and serve.` : 'Serve while it’s hot.';
}

export function methodSteps(spec: MethodSpec, amounts: Amounts): readonly string[] {
  const plate = new Plate(amounts);
  const own = special(spec, plate);
  if (own) return own;

  const grains = plate.pick(GRAINS);
  const potatoes = plate.pick(POTATOES);
  const breads = plate.pick(FLATBREADS);
  const sauce = plate.pick(SAUCE);
  const steps = prepare(plate);

  if (spec.method === 'tray') {
    const roasted = plate.pick(BROWNED, CANNED_BEANS, POTATOES, SOFTENED, VEGETABLES, ['garlic']);
    const coat = plate.pick(['olive-oil'], SPICES);
    steps.unshift('Heat the oven to 425°F (220°C).');
    steps.push(`Toss ${plate.the(roasted)} with ${plate.the(coat)} on a lined tray. Roast for 20 to 25 minutes, turning once.`);
    if (sauce.length > 0) steps.push(`Simmer ${plate.the(sauce)} in a small pan for 5 minutes to make the sauce.`);
    const cold = toppings(plate);
    if (breads.length > 0) steps.push(`Warm ${plate.the(breads)} and fill with the roasted vegetables, ${cold.replace(/^the /, '')}.`);
    else if (grains.length > 0) steps.push(`Serve over ${plate.the(grains)}${sauce.length > 0 ? ' with the sauce' : ''}${cold ? `, topped with ${cold}` : ''}.`);
    else steps.push(`Serve hot${cold ? ` with ${cold}` : ''}.`);
    return steps;
  }

  if (spec.method === 'bake') {
    steps.unshift('Heat the oven to 400°F (205°C).');
    const warm = plate.pick(CANNED_BEANS, LENTILS, VEGETABLES);
    steps.push(...cookFilling(plate, 'pan', warm));
    pushAll(steps, sauceStep(plate, sauce, '3 minutes'));
    const into = [...grains, ...potatoes, ...plate.pick(['cottage-cheese'])];
    steps.push(`Mix with ${plate.the(into)} in a baking dish, top with ${plate.the(plate.pick(MELTING))}, and bake for 18 to 22 minutes, until bubbling.`);
    const cold = toppings(plate, plate.pick(['greek-yogurt', 'hummus', 'salsa', 'hot-sauce', 'lemon']));
    steps.push(cold ? `Rest for 5 minutes and finish with ${cold}.` : 'Rest for 5 minutes before serving.');
    return steps;
  }

  const warm = plate.pick(CANNED_BEANS, LENTILS, VEGETABLES, grains.length > 0 || spec.method === 'skillet' ? POTATOES : []);

  if (spec.method === 'wrap') {
    if (spec.id === 'egg-lentil-pita') steps.push('Boil the eggs for 10 to 12 minutes until fully set, cool them in cold water, then peel and chop them.');
    else pushAll(steps, eggs(plate));
    steps.push(...cookFilling(plate, 'pan', warm));
    if (sauce.length > 0) steps.push(sauce.length === 1 && sauce[0] === 'soy-sauce'
      ? 'Stir in the soy sauce and cook for 1 minute.'
      : `Stir in ${plate.the(sauce)} and cook for 3 minutes, until thick enough to wrap.`);
    steps.push(`Warm ${plate.the(breads)} in a dry pan for 20 to 30 seconds per side.`);
    const inside = [...plate.pick(['eggs']), ...grains, ...plate.pick(MELTING)];
    const cold = toppings(plate);
    const filling = inside.length > 0 ? listed(['the filling', ...inside.map((id) => plate.name(id))]) : 'the filling';
    const pockets = breads.includes('pita');
    const single = !plate.name(breads[0]).endsWith('s');
    steps.push(`${pockets || single ? 'Spoon' : 'Divide'} ${filling} ${pockets ? 'into the' : single ? 'onto the' : 'between the'} ${listed(breads.map((id) => plate.name(id)))}, add ${cold}, and ${pockets ? 'serve' : 'roll up tightly'}.`);
    return steps;
  }

  if (spec.method === 'pasta') {
    steps.push(...cookFilling(plate, 'wide pan', warm));
    pushAll(steps, sauceStep(plate, sauce, '5 minutes'));
    steps.push(`Toss in ${plate.the(grains)} and heat through for 2 to 3 minutes.`);
    const creamy = plate.pick(['cottage-cheese'], MELTING);
    if (creamy.length > 0) steps.push(`Take the pan off the heat and stir in ${plate.the(creamy)} until ${creamy.some((id) => id !== 'cottage-cheese') ? 'melted' : 'creamy'}.`);
    const cold = plate.pick(['greek-yogurt', 'hummus', 'salsa', 'hot-sauce', 'lemon']);
    if (cold.length > 0) steps.push(`Stir in ${plate.the(cold)} and serve.`);
    return steps;
  }

  const bases = [...grains, ...(grains.length === 0 && spec.method !== 'skillet' ? potatoes : []), ...breads];
  if (spec.id === 'gochujang-tofu-bibimbap') steps.push('Fry the eggs in a nonstick pan until the yolks are fully set. Set them aside.');
  else pushAll(steps, eggs(plate));

  if (spec.method === 'curry' || spec.method === 'stew') {
    steps.push(...cookFilling(plate, 'deep pan', warm));
    pushAll(steps, sauceStep(plate, sauce, '10 to 15 minutes, until thick'));
    pushAll(steps, meltStep(plate));
    if (plate.has('cottage-cheese')) steps.push('Take the pan off the heat and stir in the cottage cheese.');
    steps.push(serveLine(plate, bases, plate.pick(['greek-yogurt', 'hummus', 'salsa', 'hot-sauce', 'lemon'])));
    return steps;
  }

  const friedRice = /fried rice/i.test(spec.title);
  steps.push(...cookFilling(plate, 'wide pan', warm));
  if (friedRice) {
    steps.push('Add the rice and fry for 3 to 4 minutes.');
    pushAll(steps, sauceStep(plate, sauce, '2 minutes'));
    steps.push(`Stir the eggs back in and finish with ${toppings(plate)}.`);
    return steps;
  }
  pushAll(steps, sauceStep(plate, sauce, '3 to 5 minutes'));
  if (plate.has('eggs') && spec.id !== 'gochujang-tofu-bibimbap') steps.push('Stir the eggs back in.');
  pushAll(steps, meltStep(plate));
  const onTop = [...(spec.id === 'gochujang-tofu-bibimbap' ? ['eggs'] : []), ...plate.pick(TOPPINGS)];
  if (spec.method === 'skillet' && plate.has('cottage-cheese')) {
    steps.push('Take the pan off the heat and stir in the cottage cheese.');
    onTop.splice(onTop.indexOf('cottage-cheese'), 1);
  }
  steps.push(serveLine(plate, bases, onTop));
  return steps;
}

/** What is on the plate, for cards and search: "Paneer with rice, bell pepper, onion, and yogurt". */
export function plateSummary(ids: readonly string[], amounts: Amounts): string {
  const plate = new Plate(amounts);
  const main = plate.pick(BROWNED, ['eggs'], CANNED_BEANS, LENTILS, ['edamame', 'cottage-cheese']);
  const lead = main.slice(0, 2);
  const skip = new Set<string>([...lead, ...AROMATICS, ...SPICES, 'olive-oil', 'lemon', 'hot-sauce', 'soy-sauce', 'tomato-paste', 'vegetable-broth']);
  const rest = ids.filter((id) => !skip.has(id)).sort((left, right) => (amounts.get(right) ?? 0) - (amounts.get(left) ?? 0)).slice(0, 4);
  const spice = plate.pick(SPICES)[0];
  const names = [...rest.map((id) => plate.name(id)), ...(spice ? [plate.name(spice)] : [])];
  if (lead.length === 0) return `${capital(listed(names))}.`;
  return `${capital(listed(lead.map((id) => plate.name(id))))} with ${listed(names)}.`;
}

/** Shopping help for amounts given cooked or drained: roughly how much dry food or how many cans that is. */
const DRY_YIELD: Readonly<Record<string, readonly [number, string]>> = {
  'basmati-rice': [2.7, 'dry'], 'brown-rice': [2.7, 'dry'], quinoa: [2.9, 'dry'], pasta: [2.3, 'dry'],
  lentils: [2.5, 'dry'], 'red-lentils': [2.5, 'dry'], 'chana-dal': [2.5, 'dry'], 'urad-dal': [2.5, 'dry'],
};

export function amountHint(id: string, grams: number): string | undefined {
  const dry = DRY_YIELD[id];
  if (dry) return `about ${Math.max(5, Math.round(grams / dry[0] / 5) * 5)} g ${dry[1]}`;
  if ((CANNED_BEANS as readonly string[]).includes(id)) {
    const cans = Math.max(0.5, Math.round((grams / 250) * 2) / 2);
    const whole = Math.floor(cans);
    const label = cans % 1 === 0 ? String(whole) : whole === 0 ? '1/2' : `${whole} 1/2`;
    return `about ${label} ${cans <= 1 ? 'can' : 'cans'} (15 oz)`;
  }
  return undefined;
}
