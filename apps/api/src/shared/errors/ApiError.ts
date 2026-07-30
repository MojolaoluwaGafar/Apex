export type ApiError = Error & {
  statusCode: number;
};

export function createApiError(
  statusCode: number,
  message: string,
): ApiError {
  return Object.assign(new Error(message), {
    name: "ApiError",
    statusCode,
  });
}