import { useLocalSearchParams } from 'expo-router';
import { AddMoney } from '../components/AddMoney';
import type { IncomeParams } from '../components/IncomeForm';

/** /income: money in. From an expected payment: ?type=extra&amount=9500&from=Acme&expected=3 */
export default function Income() {
  return <AddMoney start="income" params={useLocalSearchParams<IncomeParams>()} />;
}
