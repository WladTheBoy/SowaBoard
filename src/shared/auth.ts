export type UserRole = 'user' | 'admin'

export function isUserRole(value: unknown): value is UserRole {
  return value === 'user' || value === 'admin'
}

export const hexColorPattern = /^#[0-9a-f]{6}$/

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && hexColorPattern.test(value)
}

export interface AuthenticatedUser {
  id: string
  username: string
  email: string | null
  role: UserRole
  themeColor: string
  accentColor: string
}

export interface AuthSession {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: AuthenticatedUser
}
