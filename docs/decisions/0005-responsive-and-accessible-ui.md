# 5. Phones and accessibility

## Context

The fixed sidebar left phones with half the screen, and axe reported unnamed
controls, low contrast and invalid list markup.

## Decisions

- Below `md` (768px) the sidebar becomes a top bar with a menu drawer
  (`useIsMobile`). Only the navigation changes, so rotating a phone keeps the
  page and unsaved input.
- Narrow screens hide the season and format columns, scroll wide tables and move
  nested side tabs to the top.
- Icon-only controls are buttons with an `aria-label`.
- Text keeps a 4.5:1 contrast ratio; the theme overrides antd tokens where the
  default color fails it. Badge text color comes from `getReadableTextColor`.
- Sprites that fail to load show a placeholder icon.
- antd styles live in the `antd` CSS layer, below Tailwind utilities.
  `StyleProvider layer` sits above `ConfigProvider`, and `IconProvider` puts the
  app's `@ant-design/icons` 6 in the same layer as the copy that antd 5 ships.
  Without both, the icon styles leave the layer and status icons lose their
  color.

## Known issues

axe still reports two problems inside antd: editable tabs
(`aria-required-children`) and required selects (`aria-allowed-attr`).
