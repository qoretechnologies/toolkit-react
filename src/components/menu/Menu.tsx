import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreInput,
  ReqoreMenuDivider,
  ReqoreMenuItem,
  ReqoreMenuSection,
} from '@qoretechnologies/reqore';
import ReqoreMenu, { IReqoreMenuProps } from '@qoretechnologies/reqore/dist/components/Menu';
import { IReqoreMenuDividerProps } from '@qoretechnologies/reqore/dist/components/Menu/divider';
import { IReqoreMenuItemProps } from '@qoretechnologies/reqore/dist/components/Menu/item';
import { TReqoreIntent } from '@qoretechnologies/reqore/dist/constants/theme';
import { IReqoreEffect } from '@qoretechnologies/reqore/dist/components/Effect';
import { map, reduce, size } from 'lodash';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { useReqraftStorage } from '../../hooks/useStorage/useStorage';
import { useReqraftLabels } from '../../helpers/reqraftLabels';

export interface IReqraftMenuItem extends IReqoreMenuItemProps {
  submenu?: TReqraftMenuItem[];
  activePaths?: string[];
  to?: string;
  href?: string;
}

export type TReqraftMenuItem = IReqraftMenuItem | ({ divider: true } & IReqoreMenuDividerProps);
export type TReqraftMenu = TReqraftMenuItem[];

export interface IReqraftMenuProps extends Partial<Omit<IReqoreMenuProps, 'resizable'>> {
  hidden?: boolean;
  onHideClick?: () => void;

  defaultQuery?: string;
  onQueryChange?: (query: string) => void;

  menu: TReqraftMenu;
  inputFocusShortcut?: string;
  path?: string;

  resizable?: boolean;
  onResizeChange?: (width: number) => void;
  defaultWidth?: number;
  activeItemIntent?: TReqoreIntent;
  /**
   * How the item for the current path is drawn, in place of the tint `activeItemIntent` makes: an app
   * whose other navigation (a rail, a tab strip) marks where you are in one look gives its menu the same
   * one, so the menu and the rail never mark "here" in two colours. Its `color` is the item's icon too.
   */
  activeItemEffect?: IReqoreEffect;

  topChildren?: React.ReactNode;
  bottomChildren?: React.ReactNode;
}

export const ReqraftMenuItemsSection = styled.div``;

const StyledMenuBottomShadow = styled.div<{ $visible: boolean }>`
  height: 48px;
  margin-top: -48px;
  flex-shrink: 0;
  pointer-events: none;
  position: relative;
  z-index: 1;
  box-shadow: inset 0 -32px 28px -16px rgba(0, 0, 0, 0.95);
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.15s ease;
`;

/** Whether a menu item is the active one: `path` is one of its `activePaths` or below one. */
const isActivePath = (path: string | undefined, activePaths: string[] | undefined): boolean =>
  !!path &&
  !!activePaths?.some((activePath) => activePath === path || path.startsWith(`${activePath}/`));

export const ReqraftMenuItem = ({
  path,
  isCollapsed,
  activeIntent = 'info',
  activeEffect,
  ...props
}: TReqraftMenuItem & {
  path?: string;
  isCollapsed?: boolean;
  activeIntent?: TReqoreIntent;
  /** The current item's look (`IReqraftMenuProps.activeItemEffect`), in place of the intent's tint. */
  activeEffect?: IReqoreEffect;
}) => {
  // The item's own props decide what is drawn and are never handed on: a ReqoreMenuItem drawn `as` another
  // component (a router Link) passes the props it does not know to its element, so `activePaths` reached the
  // DOM. `to` and `href` are handed on; the link uses them.
  if ('divider' in props) {
    const { divider, ...dividerProps } = props; // eslint-disable-line @typescript-eslint/no-unused-vars
    return <ReqoreMenuDivider {...dividerProps} />;
  }

  const { activePaths, submenu, ...itemProps } = props;
  // Computed on every render, from the activePaths given now: a menu rebuilt with another item active
  // must show it.
  const isActive = isActivePath(path, activePaths);

  if (submenu) {
    return (
      <ReqoreMenuSection
        label={itemProps.label}
        icon={itemProps.icon}
        isCollapsed={isCollapsed && !isActive}
        verticalPadding='big'
        {...itemProps}
      >
        {map(submenu, (submenuData, submenuId) => (
          <ReqraftMenuItem
            key={submenuId}
            {...submenuData}
            path={path}
            activeIntent={activeIntent}
            activeEffect={activeEffect}
          />
        ))}
      </ReqoreMenuSection>
    );
  }

  return (
    <ReqoreMenuItem
      customTheme={{ main: '#050505' }}
      verticalPadding='big'
      effect={
        !isActive ? undefined
        : activeEffect ? activeEffect
        : {
            gradient: {
              colors: {
                0: `${activeIntent}:darken:3:0.4`,
                65: 'main',
                100: 'main',
              },
            },
          }
      }
      leftIconColor={
        !isActive ? undefined
        : activeEffect ? activeEffect.color
        : `${activeIntent}:lighten:10`
      }
      {...itemProps}
      // The current item drawn in `activeEffect` draws its fill whole, whatever its rows are given. A
      // transparent item draws no background, so the effect's fill was dropped and its words, set for
      // that fill, sat on the menu's own dark surface. A minimal one (every row of this menu is minimal
      // unless it says otherwise: the menu is drawn `minimal` and hands that on) draws an effect's fill
      // at a quarter of its strength, so a solid white mark came out as a faint grey wash.
      {...(isActive && activeEffect ? { transparent: false, minimal: false } : {})}
    />
  );
};

export const ReqraftMenu = ({
  defaultQuery,
  defaultWidth = 250,
  inputFocusShortcut = '/',
  hidden,
  menu,
  onQueryChange,
  onResizeChange,
  onHideClick,
  resizable,
  path,
  activeItemIntent,
  activeItemEffect,
  topChildren,
  bottomChildren,
  ...rest
}: IReqraftMenuProps) => {
  // text from the start, empty with no query: a filter with no value became controlled at the first key
  const [query, setQuery] = useState<string>(defaultQuery ?? '');
  const menuWords = useReqraftLabels().menu;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollDown, setCanScrollDown] = useState<boolean>(false);

  const [isSidebarOpen, update] = useReqraftStorage<boolean>('sidebar-open', true, false);
  const [sidebarSize, updateSidebarSize] = useReqraftStorage<number>(
    'sidebar-size',
    defaultWidth,
    false
  );

  useEffect(() => {
    if (defaultQuery) {
      setQuery(defaultQuery);
    }
  }, [defaultQuery]);

  const handleQueryChange = (newQuery: string) => {
    setQuery(newQuery);
    onQueryChange?.(newQuery);
  };

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    setCanScrollDown(el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) {
      return undefined;
    }

    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });

    const resizeObserver = new ResizeObserver(updateScrollState);
    resizeObserver.observe(el);
    Array.from(el.children).forEach((child) => resizeObserver.observe(child));

    return () => {
      el.removeEventListener('scroll', updateScrollState);
      resizeObserver.disconnect();
    };
  }, [updateScrollState, query]);

  const handleWidthChange = (newWidth: number) => {
    updateSidebarSize(newWidth);
    onResizeChange?.(newWidth);
  };

  const filteredMenu: TReqraftMenu = useMemo<TReqraftMenu>(() => {
    if (!query) {
      return menu;
    }

    const filterItems = (items: TReqraftMenu): TReqraftMenu => {
      return reduce(
        items,
        (acc, item) => {
          if ('divider' in item) {
            return acc;
          }

          if (item.submenu) {
            const submenu = filterItems(item.submenu);
            const hasChildMatch = size(submenu);

            if (hasChildMatch) {
              acc.push({
                ...item,
                submenu,
              });

              return acc;
            }
          }

          if (item.label.toString().toLowerCase().includes(query.toLowerCase())) {
            acc.push(item);
          }

          return acc;
        },
        []
      );
    };

    return filterItems(menu);
  }, [menu, query]);

  if (hidden) {
    return null;
  }

  return (
    <ReqoreMenu
      width='250px'
      minimal
      position='left'
      resizable={{
        enable: { right: resizable, left: false },
        minWidth: '250px',
        maxWidth: '350px',
        onResizeStop: (_e, _direction, _ref, d) => {
          handleWidthChange(sidebarSize + d.width);
        },
        size: {
          width: `${sidebarSize}px`,
          height: '100%',
        },
      }}
      rounded={false}
      style={{ overflowY: 'hidden' }}
      effect={{ gradient: { direction: 'to bottom', colors: { 0: '#15031b', 100: '#000000' } } }}
      {...rest}
    >
      {topChildren}
      <ReqoreControlGroup>
        <ReqoreInput
          clearButtonTapArea
          icon='Search2Line'
          minimal={false}
          flat={false}
          placeholder={menuWords.filterMenu(String(inputFocusShortcut))}
          intent={query ? 'info' : undefined}
          leftIconProps={{ size: 'small' }}
          iconColor={query ? 'info' : 'muted'}
          pill
          value={query}
          onClearClick={() => handleQueryChange('')}
          onChange={(e: any) => handleQueryChange(e.target.value)}
          focusRules={{
            shortcut: inputFocusShortcut,
            type: 'keypress',
            clearOnFocus: true,
            doNotInsertShortcut: true,
          }}
        />
        <ReqoreButton
          tapArea
          icon='SideBarLine'
          fixed
          minimal={false}
          onClick={() => {
            update(!isSidebarOpen);
            onHideClick?.();
          }}
        />
      </ReqoreControlGroup>
      <ReqoreControlGroup
        vertical
        ref={scrollRef}
        style={{ overflowY: 'auto', overflowX: 'hidden', flex: '1 auto', minHeight: 0 }}
      >
        {map(filteredMenu, (menuData, menuId) => (
          <ReqraftMenuItem
            key={menuId}
            {...menuData}
            path={path}
            isCollapsed={!query && !!(menuData as IReqraftMenuItem).submenu}
            activeIntent={activeItemIntent}
            activeEffect={activeItemEffect}
          />
        ))}
      </ReqoreControlGroup>
      {bottomChildren && <StyledMenuBottomShadow $visible={canScrollDown} />}
      {bottomChildren}
    </ReqoreMenu>
  );
};
