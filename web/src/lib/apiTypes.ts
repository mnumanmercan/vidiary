/**
 * API DTO tipleri. Şimdilik @vidieary/shared'ın aynası (web henüz shared'ı bundle
 * etmiyor). Backend, zod şemalarıyla tek doğruluk kaynağı olmayı sürdürür; bu tipler
 * yalnızca derleme zamanı sözleşmesidir. Faz 3'te shared bundle'a bağlanınca birleşecek.
 */
export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}
