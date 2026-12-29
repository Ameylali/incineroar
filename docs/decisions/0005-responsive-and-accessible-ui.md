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
- A tab list may only contain tabs, so editable tabs use `hideAdd` and render
  their add button beside the tab bar through `renderTabBar`.

## Known issues

axe reports two problems that come from antd 5 itself:

- When tabs overflow, antd puts its "more" button inside the tab list
  (`aria-required-children`).
- A `Select` in a required `Form.Item` puts `aria-required` on its wrapper as
  well as on its combobox (`aria-allowed-attr`). Screen readers still announce
  the combobox as required. No form has a required `Select` today.
