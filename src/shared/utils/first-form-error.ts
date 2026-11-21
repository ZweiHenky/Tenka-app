export function firstFormError(errors: Partial<Record<string, string>>, fieldOrder: readonly string[]): string | undefined {
  return fieldOrder.find((key) => errors[key]) ?? Object.keys(errors).find((key) => errors[key])
}
