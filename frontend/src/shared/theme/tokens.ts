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
    colorWarning: '#c4a35a',
    colorError: '#c17373',
    colorBgBase: '#f7f3ee',
    colorBgContainer: '#fffaf5',
    colorBgLayout: '#f3eee7',
    colorTextBase: '#3a342e',
    borderRadius: 14,
    wireframe: false,
  },
  components: {
    Layout: {
      headerBg: '#fffaf5',
      bodyBg: '#f3eee7',
    },
    Card: {
      colorBgContainer: '#fffaf5',
    },
    Button: {
      primaryShadow: 'none',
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
    colorTextBase: '#f2ebe3',
    borderRadius: 14,
  },
  components: {
    Layout: {
      headerBg: '#26221e',
      bodyBg: '#161412',
    },
    Card: {
      colorBgContainer: '#26221e',
    },
    Button: {
      primaryShadow: 'none',
    },
  },
}
