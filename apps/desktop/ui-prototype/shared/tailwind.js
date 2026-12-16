tailwind.config = {
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: 'var(--ink)',
          2: 'var(--ink-2)',
          3: 'var(--ink-3)',
        },
        line: {
          DEFAULT: 'var(--line)',
          soft: 'var(--line-soft)',
        },
        canvas: 'var(--canvas)',
        desk: 'var(--desk)',
        surface: 'var(--surface)',
        row: {
          DEFAULT: 'var(--row)',
          hover: 'var(--row-hover)',
        },
        segment: 'var(--segment)',
        chip: 'var(--chip)',
        pulse: 'var(--pulse)',
        ok: 'var(--ok)',
        mask: 'var(--mask)',
        onbrand: 'var(--on-brand)',
        sensitive: {
          DEFAULT: 'var(--sensitive-ink)',
          soft: 'var(--sensitive-bg)',
        },
        brand: {
          DEFAULT: 'var(--brand)',
          soft: 'var(--brand-soft)',
          ink: 'var(--brand-ink)',
        },
      },
      fontFamily: {
        sans: ['Segoe UI', 'Microsoft YaHei', 'sans-serif'],
      },
      boxShadow: {
        window: 'var(--shadow)',
      },
    },
  },
}
