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
}

export interface MyMosque {
  mosque: Mosque
  role: 'mosque_admin' | 'imam' | 'treasurer' | 'volunteer' | 'general_user'
  status: 'pending' | 'active' | 'suspended'
}
