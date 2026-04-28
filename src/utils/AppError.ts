class AppError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message); // sets error.message
    this.statusCode = statusCode; // add custom status
  }
}
export { AppError };
