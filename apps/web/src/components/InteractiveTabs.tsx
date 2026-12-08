'use client';

import { Tabs, type TabItem, type TabsProps } from '@innovanta/ui';

export type InteractiveTabItem<T extends string = string> = TabItem<T>;
export type InteractiveTabsProps<T extends string = string> = TabsProps<T>;

/**
 * App-level segmented tab wrapper delegating to the accessible `@innovanta/ui` Tabs primitive.
 */
export function InteractiveTabs<T extends string>(props: InteractiveTabsProps<T>) {
  return <Tabs {...props} />;
}
