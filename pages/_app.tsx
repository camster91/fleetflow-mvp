import type { AppProps } from 'next/app'
import Head from 'next/head'
import { SessionProvider } from '../lib/session'
import { Toaster } from 'react-hot-toast'
import { OfflineBanner } from '../components/OfflineBanner'
import { ConfirmDialogProvider } from '../components/ui/ConfirmDialog'
import '../styles/globals.css'

export default function App({ Component, pageProps }: AppProps) {
  return (
    <SessionProvider>
      <ConfirmDialogProvider>
        <OfflineBanner />
        <Head>
          <title>Stopline | Delivery dispatch for small businesses</title>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta
            name="description"
            content="Stopline is a simple app for small delivery teams: plan deliveries, give drivers their stops, and keep vehicles serviced."
          />
          <meta name="keywords" content="fleet management, delivery, logistics, vehicles, dashboard" />

          {/* Open Graph */}
          <meta property="og:title" content="Stopline" />
          <meta property="og:description" content="Delivery dispatch for small businesses." />
          <meta property="og:type" content="website" />

          {/* PWA */}
          <link rel="manifest" href="/manifest.json" />
          <meta name="theme-color" content="#0c2f29" />
        </Head>

        <Component {...pageProps} />

        <Toaster
          position="bottom-center"
          containerStyle={{ bottom: 92 }}
          gutter={10}
          toastOptions={{
            duration: 4000,
            className: 'shadow-lg',
            style: {
              background: '#102421',
              color: '#f4f8f7',
              borderRadius: '1.5rem',
              padding: '0.5rem 0.75rem 0.5rem 1.25rem',
              fontSize: '1.0625rem',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 16px 40px -24px rgb(8 43 39 / 0.45)',
            },
            success: {
              duration: 3000,
              style: {
                background: '#123c36',
                color: '#ffffff',
                border: '1px solid rgba(66,214,164,0.35)',
              },
              iconTheme: {
                primary: '#42d6a4',
                secondary: '#123c36',
              },
            },
            error: {
              duration: 4500,
              style: {
                background: '#7f1d1d',
                color: '#ffffff',
              },
              iconTheme: {
                primary: '#ffffff',
                secondary: '#7f1d1d',
              },
            },
            loading: {
              style: {
                background: '#1e293b',
                color: '#ffffff',
              },
            },
          }}
        />
      </ConfirmDialogProvider>
    </SessionProvider>
  )
}
