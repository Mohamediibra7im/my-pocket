import {
  Award,
  BriefcaseBusiness,
  Gift,
  HandCoins,
  Laptop,
  ReceiptText,
  UserRoundCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import type { IncomeType } from '../core/incomeTypes';

// Each icon shows what the money is: a job, side work on a laptop, a reward, a present, a receipt
// paid back, money handed to you, a person who has settled up, and the wallet you started with.
export const incomeIcons: Record<IncomeType, LucideIcon> = {
  salary: BriefcaseBusiness,
  freelance: Laptop,
  bonus: Award,
  gift: Gift,
  refund: ReceiptText,
  borrowed: HandCoins,
  payback: UserRoundCheck,
  opening: Wallet,
};
