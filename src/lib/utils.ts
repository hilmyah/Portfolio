import { clsx, type ClassValue } from "clsx"

/**
 * Joins classes and skips false/undefined. Conflicting classes are not resolved here, so do not
 * pass two classes for the same property (for example flex and hidden together).
 */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}
