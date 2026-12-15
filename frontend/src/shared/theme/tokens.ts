import type { ThemeConfig } from 'antd'
import { theme } from 'antd'

const fontFamily = "'Manrope', system-ui, -apple-system, sans-serif"

export const lightTheme: ThemeConfig = {
  algorithm: theme.defaultAlgorithm,
  token: {
    fontFamily,
    colorPrimary: '#6f8f7a',
    colorInfo: '#6f8f7a',
    colorSuccess: '#5f8d6a',
    colorWarning: '#c48a2e',
    colorError: '#c17373',
    colorBgBase: '#f7f3ee',
    colorBgContainer: '#fffaf5',
    colorBgLayout: '#f3eee7',
    colorBgElevated: '#fffaf5',
    colorTextBase: '#3a342e',
    colorBorder: 'rgba(58, 52, 46, 0.16)',
    colorBorderSecondary: 'rgba(58, 52, 46, 0.10)',
    colorSplit: 'rgba(58, 52, 46, 0.08)',
    borderRadius: 12,
    borderRadiusLG: 16,
    borderRadiusSM: 8,
    controlHeight: 40,
    wireframe: false,
  },
  components: {
    Layout: {
      bodyBg: '#f3eee7',
      headerBg: '#fffaf5',
      siderBg: '#fffaf5',
    },
    Card: {
      colorBgContainer: '#fffaf5',
    },
    Button: {
      primaryShadow: 'none',
      defaultShadow: 'none',
      dangerShadow: 'none',
      fontWeight: 600,
    },
    Table: {
      headerBg: 'transparent',
      headerColor: '#8a8076',
      rowHoverBg: 'rgba(111, 143, 122, 0.06)',
      borderColor: 'rgba(58, 52, 46, 0.08)',
      headerSplitColor: 'transparent',
      cellPaddingBlock: 14,
      cellPaddingInline: 16,
    },
    Menu: {
      itemBg: 'transparent',
      itemSelectedBg: '#e4efe7',
      itemSelectedColor: '#3f5a49',
      itemColor: '#6f665c',
      itemHoverBg: 'rgba(111, 143, 122, 0.08)',
      itemHoverColor: '#3a342e',
      itemBorderRadius: 10,
      itemHeight: 42,
    },
    Modal: {
      contentBg: '#fffaf5',
      headerBg: '#fffaf5',
      titleColor: '#3a342e',
    },
    Segmented: {
      trackBg: 'rgba(58, 52, 46, 0.06)',
      itemSelectedBg: '#fffaf5',
      itemSelectedColor: '#3a342e',
      itemColor: '#7a7168',
    },
    Tabs: {
      itemSelectedColor: '#3f5a49',
      inkBarColor: '#6f8f7a',
      itemColor: '#7a7168',
      itemHoverColor: '#3a342e',
    },
    Progress: {
      defaultColor: '#6f8f7a',
      remainingColor: 'rgba(58, 52, 46, 0.08)',
    },
    Tag: {
      defaultBg: 'rgba(58, 52, 46, 0.06)',
      defaultColor: '#6f665c',
    },
    Input: {
      activeBorderColor: '#6f8f7a',
      hoverBorderColor: '#8faf9a',
    },
  },
}

export const darkTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    fontFamily,
    colorPrimary: '#8faf9a',
    colorInfo: '#8faf9a',
    colorSuccess: '#7fad8a',
    colorWarning: '#d4b36a',
    colorError: '#d19393',
    colorBgBase: '#1c1a18',
    colorBgContainer: '#26221e',
    colorBgLayout: '#161412',
    colorBgElevated: '#2d2823',
    colorTextBase: '#f2ebe3',
    colorBorder: 'rgba(242, 235, 227, 0.16)',
    colorBorderSecondary: 'rgba(242, 235, 227, 0.10)',
    colorSplit: 'rgba(242, 235, 227, 0.08)',
    borderRadius: 12,
    borderRadiusLG: 16,
    borderRadiusSM: 8,
    controlHeight: 40,
  },
  components: {
    Layout: {
      bodyBg: '#161412',
      headerBg: '#26221e',
      siderBg: '#26221e',
    },
    Card: {
      colorBgContainer: '#26221e',
    },
    Button: {
      primaryShadow: 'none',
      defaultShadow: 'none',
      dangerShadow: 'none',
      fontWeight: 600,
    },
    Table: {
      headerBg: 'transparent',
      headerColor: '#a89e93',
      rowHoverBg: 'rgba(143, 175, 154, 0.08)',
      borderColor: 'rgba(242, 235, 227, 0.08)',
      headerSplitColor: 'transparent',
      cellPaddingBlock: 14,
      cellPaddingInline: 16,
    },
    Menu: {
      itemBg: 'transparent',
      itemSelectedBg: '#2c3b32',
      itemSelectedColor: '#cfe3d6',
      itemColor: '#c3b8ab',
      itemHoverBg: 'rgba(143, 175, 154, 0.10)',
      itemHoverColor: '#f2ebe3',
      itemBorderRadius: 10,
      itemHeight: 42,
    },
    Modal: {
      contentBg: '#26221e',
      headerBg: '#26221e',
      titleColor: '#f2ebe3',
    },
    Segmented: {
      trackBg: 'rgba(242, 235, 227, 0.06)',
      itemSelectedBg: '#35302a',
      itemSelectedColor: '#f2ebe3',
      itemColor: '#a89e93',
    },
    Tabs: {
      itemSelectedColor: '#cfe3d6',
      inkBarColor: '#8faf9a',
      itemColor: '#a89e93',
      itemHoverColor: '#f2ebe3',
    },
    Progress: {
      defaultColor: '#8faf9a',
      remainingColor: 'rgba(242, 235, 227, 0.08)',
    },
    Tag: {
      defaultBg: 'rgba(242, 235, 227, 0.06)',
      defaultColor: '#c3b8ab',
    },
    Input: {
      activeBorderColor: '#8faf9a',
      hoverBorderColor: '#a3c2ae',
    },
  },
}
