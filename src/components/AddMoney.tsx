import { useState } from 'react';
import { IncomeForm, type IncomeParams } from './IncomeForm';
import type { Mode } from './ModeSwitch';
import { Still } from './motion';
import { SpendingForm } from './SpendingForm';

/**
 * Spending and Income on one screen. Switching swaps the form in place: going from one route to the
 * other would slide a whole new page up from the bottom.
 */
export function AddMoney({ start, params: first = {} }: { start: Mode; params?: IncomeParams }) {
  const [mode, setMode] = useState(start);
  const [params, setParams] = useState(first);
  const [switched, setSwitched] = useState(false);
  function change(next: Mode) {
    setSwitched(true);
    setMode(next);
  }
  return (
    <Still value={switched}>
      {mode === 'income' ? (
        <IncomeForm params={params} onMode={change} />
      ) : (
        <SpendingForm
          onMode={change}
          onIncome={(found) => {
            setParams(found);
            change('income');
          }}
        />
      )}
    </Still>
  );
}
