export type UserRole = 'user' | 'admin'

export function isUserRole(value: unknown): value is UserRole {
  return value === 'user' || value === 'admin'
}

export interface AuthenticatedUser {
  id: string
  username: string
  email: string | null
  role: UserRole
}

export interface AuthSession {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: AuthenticatedUser
}
