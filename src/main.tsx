import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ConvexProvider, ConvexReactClient } from 'convex/react'
import './index.css'
import App from './App.tsx'

function createConvexClient(): ConvexReactClient | null {
  const url = import.meta.env.VITE_CONVEX_URL
  if (!url) return null
  if (!/^https?:\/\//.test(url)) {
    console.warn(
      '[convex] VITE_CONVEX_URL is set but is not an absolute URL ' +
        '(must start with https://). Running without Convex. Value:',
      url,
    )
    return null
  }
  try {
    return new ConvexReactClient(url)
  } catch (err) {
    console.warn('[convex] Failed to initialize client, running without Convex:', err)
    return null
  }
}

const convex = createConvexClient()

const tree = convex ? (
  <ConvexProvider client={convex}>
    <App />
  </ConvexProvider>
) : (
  <App />
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>{tree}</StrictMode>,
)
