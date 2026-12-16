export function parseConfirmation(answer: string): boolean | null {
  const value = answer.trim().toLowerCase()
  if (value === '' || value === 'y' || value === 'yes') {
    return true
  }
  if (value === 'n' || value === 'no') {
    return false
  }
  return null
}
