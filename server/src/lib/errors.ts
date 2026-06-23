/** Uygulama hatası: tutarlı hata response'u için kod + HTTP status taşır. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
