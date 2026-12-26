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
