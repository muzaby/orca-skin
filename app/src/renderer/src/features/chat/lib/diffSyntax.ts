import type { ThemedToken } from 'shiki'
import type { DiffLine } from './diffLines'

export type DiffSyntaxTokens = ReadonlyMap<
  DiffLine,
  { old?: readonly ThemedToken[]; new?: readonly ThemedToken[] }
>
