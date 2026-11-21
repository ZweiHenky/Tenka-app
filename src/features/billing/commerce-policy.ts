export const MAX_COMMERCE_CAPACITY = 10
export const COMMERCE_CAPACITIES = Array.from({ length: MAX_COMMERCE_CAPACITY - 1 }, (_, index) => index + 2)

export function isCommerceCapacity(capacity: number): boolean {
  return Number.isInteger(capacity) && capacity >= 2 && capacity <= MAX_COMMERCE_CAPACITY
}
