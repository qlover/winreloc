export interface SelectItemType {
  readonly label: string
  readonly value: string
}

export interface PromptServiceInterface {
  question(text: string): Promise<string>
  select(title: string, items: readonly SelectItemType[], initialIndex?: number): Promise<string | null>
  close(): void
}
