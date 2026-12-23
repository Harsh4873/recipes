import { CalendarDays } from 'lucide-react';
import { BuyLink } from './BuyLink';
import { weekGrocery, type GroceryLine } from './week';
import type { WeekPlan } from './types';

/** What this week's planned meals need, ready to add to the list. */
export function WeekGrocery({
  plan,
  onAdd,
}: {
  readonly plan: WeekPlan;
  readonly onAdd: (lines: readonly GroceryLine[]) => void;
}) {
  const lines = weekGrocery(plan);
  if (!lines.length) return null;
  return (
    <section className="grocery-group planner-grocery">
      <header>
        <div><CalendarDays aria-hidden="true" /><h3>This week’s meals need {lines.length} {lines.length === 1 ? 'item' : 'items'}</h3></div>
        <button className="secondary-button" type="button" onClick={() => onAdd(lines)}>Add all to my list</button>
      </header>
      <details>
        <summary>See the items</summary>
        <ul>
          {lines.map((line) => (
            <li key={line.key}>
              <span>{line.name}</span>
              <span>{line.amountLabel}</span>
              <BuyLink href={line.walmartUrl} />
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
