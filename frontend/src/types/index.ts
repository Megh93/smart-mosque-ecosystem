export interface User {
  id: string
  email: string
  full_name: string
  phone: string | null
  is_super_admin: boolean
}

export interface Mosque {
  id: string
  name: string
  slug: string
  address: string | null
  city: string | null
  country: string | null
  status: 'pending' | 'verified' | 'suspended'
  time_adjustments?: Record<string, number>
  currency?: string
}

export interface MyMosque {
  mosque: Mosque
  role: 'mosque_admin' | 'imam' | 'treasurer' | 'volunteer' | 'general_user'
  status: 'pending' | 'active' | 'suspended'
}

export interface PrayerEntry {
  prayer: string
  adhan_time: string
  iqamah_time: string | null
}

export interface NextPrayer extends PrayerEntry {
  seconds_remaining: number
}

export interface DayTimes {
  date: string
  timezone: string
  calculation_method: string
  asr_school: string
  adjustments: Record<string, number>
  sunrise: string
  prayers: PrayerEntry[]
  next_prayer: NextPrayer | null
  note: string
}

export interface ActivityItem {
  id: number
  action: string
  description: string
  actor_name: string | null
  created_at: string
}

export interface DashboardData {
  mosque_name: string
  mosque_status: string
  members: {
    total_active: number
    pending: number
    suspended: number
    by_role: Record<string, number>
  }
  recent_activity: ActivityItem[]
}

export type Role = MyMosque['role']

export interface DirectoryMosque {
  id: string
  name: string
  slug: string
  city: string | null
  country: string | null
}

export interface Member {
  id: string
  user_id: string
  full_name: string
  email: string
  phone: string | null
  role: Role
  status: 'pending' | 'active' | 'suspended'
  joined_at: string
}

export interface Campaign {
  id: string
  title: string
  description: string | null
  target_amount: string | null
  start_date: string | null
  end_date: string | null
  status: 'draft' | 'active' | 'closed'
  raised: string
  percent: number | null
}

export interface Totals {
  income: string
  expenses: string
  balance: string
}

export interface FinanceSummary {
  currency: string
  all_time: Totals
  this_month: Totals
  by_fund: { fund: string; income: string; expenses: string; balance: string }[]
  expense_by_category: { category: string; total: string }[]
  monthly: (Totals & { month: string })[]
}

export interface Donation {
  id: string
  receipt_no: string
  donor_name: string | null
  is_anonymous: boolean
  category: string
  amount: string
  method: string
  reference: string | null
  status: string
  donated_at: string
  campaign_id: string | null
  notes: string | null
  voided_at: string | null
  void_reason: string | null
}

export interface Expense {
  id: string
  category: string
  fund: string
  amount: string
  description: string
  payee: string | null
  reference: string | null
  spent_at: string
  voided_at: string | null
  void_reason: string | null
}

export interface MyDonation {
  id: string
  receipt_no: string
  amount: string
  category: string
  method: string
  status: string
  donated_at: string
  voided_at: string | null
}

export interface Receipt {
  receipt_no: string
  mosque_name: string
  mosque_address: string | null
  currency: string
  donor_name: string
  amount: string
  category: string
  method: string
  reference: string | null
  donated_at: string
  campaign_title: string | null
  recorded_by_name: string | null
  voided: boolean
  void_reason: string | null
}
