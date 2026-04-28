export function sendSuccess(
  res: any,
  status: number,
  message: string,
  data?: any,
) {
  return res.status(status).json({
    success: true,
    message,
    data,
  });
}
