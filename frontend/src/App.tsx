import { BrowserRouter } from 'react-router-dom'
import { ThemeProvider } from './app/theme'
import { AppRouter } from './app/router'
import { AuthProvider } from './shared/auth'

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
