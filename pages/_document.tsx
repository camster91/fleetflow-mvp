import { Html, Head, Main, NextScript } from 'next/document'
import { siteUrl } from '../lib/siteUrl'

export default function Document() {
  // Link previews (Slack, iMessage, LinkedIn) only load share images from full addresses.
  const base = siteUrl()
  return (
    <Html lang="en">
      <Head>
        {/* Preconnect to Google Fonts */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />

        {/* Inter Font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />

        {/* Favicon */}
        <link rel="icon" type="image/x-icon" href="/brand/icons/favicon.ico" />
        <link rel="icon" type="image/png" sizes="32x32" href="/brand/icons/favicon-32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/brand/icons/favicon-16.png" />

        {/* Apple Touch Icon */}
        <link rel="apple-touch-icon" sizes="180x180" href="/brand/icons/apple-touch-icon.png" />

        {/* PWA Manifest */}
        <link rel="manifest" href="/manifest.json" />

        {/* Theme Color */}
        <meta name="theme-color" content="#123C36" />
        <meta name="msapplication-TileColor" content="#123C36" />

        {/* Open Graph / Social Media (og:type, title and description come from _app and each page) */}
        <meta property="og:site_name" content="Stopline" />
        <meta property="og:image" content={`${base}/brand/og-image.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="Stopline: fleet operations, organized." />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={`${base}/brand/twitter-card.png`} />
      </Head>
      <body className="font-sans antialiased bg-slate-50">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
