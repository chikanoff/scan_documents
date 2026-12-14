import { ThemeProvider } from './app/theme'
import { AppRouter } from './app/router'

export function App() {
  return (
    <ThemeProvider>
      <AppRouter />
    </ThemeProvider>
  )
}
