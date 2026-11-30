import { memo, type ReactNode } from 'react'

/** Rows per memoized block — an attach commit re-renders only the block that grows. */
export const PROGRESSIVE_BLOCK_ROWS = 50

interface BlockProps<Item> {
  items: readonly Item[]
  from: number
  to: number
  renderRow: (item: Item) => ReactNode
}

const Block = memo(function Block<Item>({ items, from, to, renderRow }: BlockProps<Item>) {
  return <>{items.slice(from, to).map((item) => renderRow(item))}</>
}) as <Item>(props: BlockProps<Item>) => React.JSX.Element

/**
 * 0335 D-014 · AC17 ②: the first `rendered` rows as fragments of memoized blocks. Appending a
 * chunk changes only the last block's `to` (and adds new blocks), so React work per commit is the
 * chunk, not the whole attached list. The DOM is the same flat row sequence as `map`.
 */
export function ProgressiveBlocks<Item>({
  items,
  rendered,
  renderRow
}: {
  items: readonly Item[]
  rendered: number
  renderRow: (item: Item) => ReactNode
}): React.JSX.Element {
  const blocks: React.JSX.Element[] = []
  for (let from = 0; from < rendered; from += PROGRESSIVE_BLOCK_ROWS)
    blocks.push(
      <Block
        key={from}
        items={items}
        from={from}
        to={Math.min(rendered, from + PROGRESSIVE_BLOCK_ROWS)}
        renderRow={renderRow}
      />
    )
  return <>{blocks}</>
}
