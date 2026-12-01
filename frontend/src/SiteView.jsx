import { lazy, Suspense } from 'react'
import App from './App.jsx'

const WishListAdmin = lazy(() => import('./WishListAdmin.jsx'))

export default function SiteView() {
  if (new URLSearchParams(window.location.search).get('view') !== 'wishlist-admin') return <App />
  return (
    <Suspense fallback={<p role="status">Loading moderation…</p>}>
      <WishListAdmin />
    </Suspense>
  )
}
