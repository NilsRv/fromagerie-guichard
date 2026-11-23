export function errorCode(error: unknown): string | undefined {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string"
  )
    return error.code;
  return undefined;
}

export function errorKind(error: unknown): string {
  return (
    errorCode(error) || (error instanceof Error ? error.name : "UnknownError")
  );
}
