import { BriefcaseBusiness, Bus, ShoppingBag, Utensils } from 'lucide-react'
import type { Transaction } from '../finance/FinanceComponents'

export const demoSummary = { openingBalance: 10000, income: 65000, expenses: 25320, totalBalance: 49680 }
export const demoWallets = [
  { id: 'cash', name: 'Cash', balance: 8500, type: 'cash' as const },
  { id: 'bank', name: 'Bank', balance: 31180, type: 'bank' as const },
  { id: 'bkash', name: 'bKash', balance: 10000, type: 'mobile' as const },
]
export const demoTransactions: Transaction[] = [
  { id: 'lunch', title: 'Lunch', category: 'Food', amount: 450, type: 'expense', date: '16 Dec', icon: <Utensils className="size-4"/> },
  { id: 'tuition', title: 'Tuition', category: 'Income', amount: 15000, type: 'income', date: '15 Dec', icon: <BriefcaseBusiness className="size-4"/> },
  { id: 'transport', title: 'Transport', category: 'Travel', amount: 120, type: 'expense', date: '14 Dec', icon: <Bus className="size-4"/> },
  { id: 'shopping', title: 'Shopping', category: 'Lifestyle', amount: 2500, type: 'expense', date: '12 Dec', icon: <ShoppingBag className="size-4"/> },
]
export const spendingTrend = [
  { day: '1', expense: 900 }, { day: '5', expense: 2400 }, { day: '9', expense: 1650 },
  { day: '13', expense: 4200 }, { day: '17', expense: 2800 }, { day: '21', expense: 4900 },
  { day: '25', expense: 3100 }, { day: '30', expense: 5370 },
]
export const categoryData = [
  { name: 'Housing', value: 9000 }, { name: 'Food', value: 5720 }, { name: 'Transport', value: 3100 },
  { name: 'Shopping', value: 4500 }, { name: 'Other', value: 3000 },
]
