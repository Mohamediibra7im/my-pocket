import {
  Award,
  BriefcaseBusiness,
  Gift,
  HandCoins,
  Laptop,
  ReceiptText,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react-native';
import type { IncomeType } from '../core/incomeTypes';

// Each icon shows what the money is: a job, side work on a laptop, a reward, a present, a receipt
// paid back, money handed to you, and a person who has settled up.
export const incomeIcons: Record<IncomeType, LucideIcon> = {
  salary: BriefcaseBusiness,
  freelance: Laptop,
  bonus: Award,
  gift: Gift,
  refund: ReceiptText,
  borrowed: HandCoins,
  payback: UserRoundCheck,
};
