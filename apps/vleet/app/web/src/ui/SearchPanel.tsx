interface SearchProps {
  open: boolean
  count: number
  result: string
  onKey: (event: KeyboardEvent) => void
  onQuery: () => void
  onMove: (delta: number) => void
  onClose: () => void
  onReplace: (all: boolean) => void
}

export function SearchPanel({open, count, result, onKey, onQuery, onMove, onClose, onReplace}: SearchProps) {
  return (
    <section
      id="search"
      role="search"
      aria-label="検索と置換"
      hidden={!open}
      onKeyDown={(e) => onKey(e.nativeEvent)}
    >
      <div>
        <input
          id="query"
          onInput={() => onQuery()}
          type="text"
          placeholder="検索"
          aria-label="検索する文字"
          autoComplete="off"
        />
        <output id="matches" aria-live="polite">
          {result}
        </output>
        <button
          id="previousMatch"
          disabled={!count}
          onClick={() => onMove(-1)}
          aria-label="前の一致"
          title="前へ（Shift + Enter）"
        >
          ↑
        </button>
        <button
          id="nextMatch"
          disabled={!count}
          onClick={() => onMove(1)}
          aria-label="次の一致"
          title="次へ（Enter）"
        >
          ↓
        </button>
        <button id="endSearch" onClick={() => onClose()} aria-label="検索を閉じる" title="閉じる（Esc）">
          ×
        </button>
      </div>
      <div>
        <input
          id="replacement"
          type="text"
          placeholder="置換後の文字"
          aria-label="置換後の文字"
          autoComplete="off"
        />
        <label>
          <input id="caseSensitive" onChange={() => onQuery()} type="checkbox" />
          大文字・小文字を区別
        </label>
        <button id="replaceOne" disabled={!count} onClick={() => onReplace(false)}>
          置換
        </button>
        <button id="replaceAll" disabled={!count} onClick={() => onReplace(true)}>
          すべて置換
        </button>
      </div>
    </section>
  )
}
